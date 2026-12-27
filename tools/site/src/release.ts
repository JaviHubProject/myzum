/**
 * Publicar sin comandos (ADR 0033). Lo que hay en internet se guarda aparte, tal como salió, y de
 * ahí parten las siguientes publicaciones: una mejora de Myzum nunca saca un cambio a medias.
 */
import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { documentOf } from './document.ts';

/** La copia del código desde la que se está ejecutando esto. */
export const ROOT = resolve(fileURLToPath(new URL('../../../', import.meta.url)));
/**
 * De este usuario y fuera de cualquier copia del código. Fija a propósito: el servicio y los
 * comandos sueltos tienen que mirar en el mismo sitio.
 */
export const STATE = join(homedir(), '.local/state/myzum');
/** La copia del código que solo toca el servicio. */
export const OWN_CODE = join(STATE, 'codigo');

/** Una página y su PDF, en bytes: lo que se enseña es lo que se publica. */
export interface Page {
  name: string;
  yaml: Buffer;
  pdf: Buffer | null;
}

export function readPage(file: string): Page {
  const pdf = documentOf(file);
  return {
    name: basename(file),
    yaml: readFileSync(file),
    pdf: existsSync(pdf) ? readFileSync(pdf) : null,
  };
}

/** Una carpeta con páginas. Se cambia entera: nunca mezcla lo de antes y lo de ahora. */
export class Shelf {
  readonly dir: string;
  constructor(name: string, state = STATE) {
    this.dir = join(state, name);
  }

  files(): string[] {
    if (!existsSync(this.dir)) return [];
    return readdirSync(this.dir)
      .filter((f) => f.endsWith('.myzum.yaml'))
      .sort()
      .map((f) => join(this.dir, f));
  }
  pages(): Page[] {
    return this.files().map(readPage);
  }

  set(pages: readonly Page[]): void {
    const up = join(this.dir, '..');
    mkdirSync(up, { recursive: true, mode: 0o700 });
    const next = mkdtempSync(join(up, '.nuevo-'));
    for (const { name, yaml, pdf } of pages) {
      writeFileSync(join(next, name), yaml, { mode: 0o600 });
      if (pdf) writeFileSync(join(next, documentOf(name)), pdf, { mode: 0o600 });
    }
    // La de antes se aparta, no se borra, hasta que la nueva está en su sitio.
    const old = `${next}-antes`;
    if (existsSync(this.dir)) renameSync(this.dir, old);
    renameSync(next, this.dir);
    rmSync(old, { recursive: true, force: true });
  }
  clear(): void {
    rmSync(this.dir, { recursive: true, force: true });
  }
}

/** Lo que hay construido en esta copia del código, listo para subir. */
export const builtPages = () => new Shelf('paginas', join(ROOT, 'apps/web/.site-pages'));

/** Las mismas páginas, byte a byte. */
export function samePage(a: Page | undefined, b: Page | undefined): boolean {
  if (!a || !b) return false;
  const pdf = a.pdf === null || b.pdf === null ? a.pdf === b.pdf : a.pdf.equals(b.pdf);
  return a.name === b.name && a.yaml.equals(b.yaml) && pdf;
}

/** Ejecuta algo y devuelve lo que imprime (sus avisos, solo si falla). Falla si acaba mal o tarda demasiado. */
export type Run = (
  command: string,
  args: readonly string[],
  minutes?: number,
  /** Lo que recibe por su entrada. Nunca se escribe en ningún otro sitio. */
  input?: string,
) => Promise<string>;

export const runIn =
  (cwd: string): Run =>
  (command, args, minutes = 10, input = '') =>
    new Promise((done, fail) => {
      // Sin shell y con la entrada cerrada: ni se interpreta nada ni se queda esperando una respuesta.
      const child = spawn(command, args, {
        cwd,
        stdio: ['pipe', 'pipe', 'pipe'],
        // Con grupo propio: al cortarlo caen también los procesos que haya abierto.
        detached: true,
        env: {
          ...process.env,
          CI: 'true',
          GIT_TERMINAL_PROMPT: '0',
          WRANGLER_SEND_METRICS: 'false',
          // Que su registro en disco no lleve lo que manda a Cloudflare.
          WRANGLER_LOG_SANITIZE: 'true',
        },
      });
      // Si acaba antes de leerla, ya se sabrá por cómo ha terminado.
      child.stdin.on('error', () => undefined);
      child.stdin.end(input);
      let [out, all] = ['', ''];
      let late = false;
      const keep = (d: Buffer) => (all = (all + d.toString()).slice(-200_000));
      child.stdout.on('data', (d: Buffer) => {
        out = (out + d.toString()).slice(-200_000);
        keep(d);
      });
      child.stderr.on('data', keep);
      const name = `${basename(command)} ${args.map((a) => basename(a)).join(' ')}`;
      const timer = setTimeout(() => {
        late = true;
        try {
          if (child.pid) process.kill(-child.pid, 'SIGKILL');
        } catch {
          // Ya había terminado.
        }
        fail(new Error(`${name} ha tardado demasiado`));
      }, minutes * 60_000);
      child.on('error', (error) => {
        clearTimeout(timer);
        fail(error);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (late) return;
        if (code === 0) return done(out);
        fail(new Error(`${name} ha fallado:\n${all.trim().split('\n').slice(-6).join('\n')}`));
      });
    });

/**
 * Espera a que no quede nada por hacer: ni en la cola, ni a medias. Lo que se pida mientras tanto,
 * también cuenta.
 */
export async function settled(
  line: (job: () => Promise<void>) => Promise<void>,
  busy: () => boolean,
  pause = 5000,
): Promise<void> {
  for (;;) {
    await line(() => Promise.resolve());
    if (!busy()) return;
    await new Promise((next) => setTimeout(next, pause));
  }
}

const tool = (name: string) => join('tools/site/src', name);

/**
 * Construye y sube unas páginas con el código de `exec`. `deploy.ts` apunta lo publicado solo si ha
 * salido bien. Falso si no hay nada que publicar.
 */
export async function release(files: readonly string[], exec: Run): Promise<boolean> {
  if (!files.length) return false;
  await exec(process.execPath, [tool('build.ts'), ...files]);
  await exec(process.execPath, [tool('deploy.ts'), '--yes']);
  return true;
}

/** Un dato suelto que tiene que sobrevivir a los reinicios. */
export class Note {
  readonly #file: string;
  constructor(name: string, state = STATE) {
    this.#file = join(state, name);
  }
  read(): string {
    return existsSync(this.#file) ? readFileSync(this.#file, 'utf8').trim() : '';
  }
  write(text: string): void {
    mkdirSync(join(this.#file, '..'), { recursive: true, mode: 0o700 });
    writeFileSync(this.#file, `${text}\n`, { mode: 0o600 });
  }
}
