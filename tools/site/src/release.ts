/**
 * Publicar sin comandos (ADR 0033). Lo que su dueño ha dado por bueno se guarda aparte, y de ahí
 * salen todas las publicaciones: una mejora de Myzum nunca saca a internet un cambio a medias.
 */
import { spawn } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { documentOf } from './document.ts';

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** Fuera del repo: solo de este equipo y de su usuario. */
export const stateDir = (): string =>
  join(process.env['XDG_STATE_HOME'] || join(homedir(), '.local/state'), 'myzum');

export class Approved {
  readonly dir: string;
  constructor(state = stateDir()) {
    this.dir = join(state, 'publicado');
  }

  /** Los archivos dados por buenos, o ninguno si aún no se ha publicado nada. */
  files(): string[] {
    if (!existsSync(this.dir)) return [];
    return readdirSync(this.dir)
      .filter((f) => f.endsWith('.myzum.yaml'))
      .sort()
      .map((f) => join(this.dir, f));
  }

  /** Copia una página y su PDF. Si ya no tiene PDF, el de antes también se quita. */
  add(file: string): void {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const put = (from: string) => {
      const to = join(this.dir, basename(from));
      if (!existsSync(from)) return rmSync(to, { force: true });
      copyFileSync(from, `${to}.tmp`);
      chmodSync(`${to}.tmp`, 0o600);
      renameSync(`${to}.tmp`, to);
    };
    put(documentOf(file));
    put(file);
  }

  /** Deja exactamente estas páginas: las que ya no están dejan de publicarse. */
  set(files: readonly string[]): void {
    for (const old of this.files()) {
      if (files.some((f) => basename(f) === basename(old))) continue;
      rmSync(old);
      rmSync(documentOf(old), { force: true });
    }
    for (const file of files) this.add(file);
  }

  /** Lo que se está editando es lo mismo que hay publicado. */
  matches(file: string): boolean {
    const same = (a: string, b: string) =>
      existsSync(a) === existsSync(b) &&
      (!existsSync(a) || readFileSync(a).equals(readFileSync(b)));
    const own = join(this.dir, basename(file));
    return existsSync(own) && same(file, own) && same(documentOf(file), documentOf(own));
  }
}

/** Ejecuta algo y devuelve lo que imprime. Falla si acaba mal o tarda demasiado. */
export type Run = (command: string, args: readonly string[], minutes?: number) => Promise<string>;

export const run: Run = (command, args, minutes = 10) =>
  new Promise((done, fail) => {
    // Sin shell y sin entrada: ni se interpreta nada ni se puede quedar esperando una respuesta.
    const child = spawn(command, args, {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: minutes * 60_000,
      env: { ...process.env, CI: 'true', GIT_TERMINAL_PROMPT: '0', WRANGLER_SEND_METRICS: 'false' },
    });
    let out = '';
    const keep = (d: Buffer) => (out = (out + d.toString()).slice(-200_000));
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.on('error', fail);
    child.on('close', (code) => {
      if (code === 0) return done(out);
      const last = out.trim().split('\n').slice(-6).join('\n');
      fail(new Error(`${command} ${args.join(' ')} ha fallado:\n${last}`));
    });
  });

const tool = (name: string) => join(ROOT, 'tools/site/src', name);

/** Construye y sube lo dado por bueno. Falso si no hay nada que publicar. */
export async function release(files: readonly string[], exec: Run = run): Promise<boolean> {
  if (!files.length) return false;
  await exec(process.execPath, [tool('build.ts'), ...files]);
  await exec(process.execPath, [tool('deploy.ts'), '--yes']);
  return true;
}

/** Un dato suelto que tiene que sobrevivir a los reinicios. */
export class Note {
  readonly #file: string;
  constructor(name: string, state = stateDir()) {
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
