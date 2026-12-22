/**
 * `node tools/site/src/edit.ts [local/<nombre>.myzum.yaml]`: abre el editor sobre ese archivo en
 * http://localhost:8788. Escucha solo en este equipo (ADR 0032).
 *
 *   --auto   además, cada pocos minutos trae las mejoras de Myzum y las pone en tu web (ADR 0033)
 *   --unit   escribe el servicio de systemd que lo deja siempre en marcha, y termina
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { loadConfig } from '../../dev-seed/src/seed.ts';
import { createEditor, HOST } from './edit-app.ts';
import type { Publisher } from './edit-app.ts';
import { serverOf } from './edit-server.ts';
import { printable } from './pages.ts';
import { Approved, release, ROOT } from './release.ts';
import { unitOf } from './unit.ts';
import { update } from './updates.ts';

const DIST = join(ROOT, 'apps/web/dist');
const EVERY = 5 * 60_000;
const stop = (why: string): never => {
  console.error(`✖ ${why}`);
  process.exit(1);
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    auto: { type: 'boolean', default: false },
    unit: { type: 'boolean', default: false },
  },
});
const [asked] = positionals;
const found = readdirSync(join(ROOT, 'local')).filter((f) => f.endsWith('.myzum.yaml'));
if (!asked && found.length > 1) {
  stop(`Hay varias páginas: di cuál.\n    ${found.map((f) => `local/${f}`).join('\n    ')}`);
}
const file = asked ? resolve(asked) : join(ROOT, 'local', found[0] ?? '');
if (!file.endsWith('.myzum.yaml') || !existsSync(file)) stop('No hay ningún local/*.myzum.yaml.');
if (values.unit) {
  if (process.getuid?.() === 0) stop('Lánzalo con tu usuario: el servicio no debe ser root.');
  const unit = unitOf({
    user: userInfo().username,
    root: ROOT,
    node: process.execPath,
    path: process.env['PATH'] ?? '',
    file,
  });
  if (!unit) stop('El usuario o alguna ruta lleva caracteres que un servicio no admite.');
  process.stdout.write(unit ?? '');
  process.exit(0);
}
// En marcha siempre, no se para: la próxima comprobación la vuelve a compilar.
if (!values.auto && !existsSync(join(DIST, 'index.html')))
  stop('Falta la web compilada: `pnpm build:web`.');
const loaded = loadConfig(readFileSync(file, 'utf8'));
if (!loaded.ok) stop(`${basename(file)}:\n    ${loaded.issues.map(printable).join('\n    ')}`);

const approved = new Approved();
const say = (text: string) => console.log(printable(text));

/** Publicar y actualizar escriben en la misma carpeta: nunca a la vez. */
let queue: Promise<void> = Promise.resolve();
const next = (job: () => Promise<void>): Promise<void> => (queue = queue.then(job, job));

let state: ReturnType<Publisher['state']> = 'idle';
const publisher: Publisher = {
  state: () => state,
  current: () => approved.matches(file),
  start: () => {
    state = 'working';
    // La copia se hace ya: es lo que se acaba de enseñar, aunque luego se siga editando.
    approved.add(file);
    void next(async () => {
      try {
        await release(approved.files());
        state = 'idle';
        say('✔ Publicado.');
      } catch (error) {
        state = 'failed';
        console.error(error instanceof Error ? error.message : 'error desconocido');
      }
    });
  },
};

const editor = createEditor(file, DIST, publisher);
const server = serverOf(editor.fetch);
const port = Number(HOST.split(':')[1]);
server.on('error', (e: NodeJS.ErrnoException) =>
  stop(e.code === 'EADDRINUSE' ? 'El editor ya está abierto en otra ventana.' : e.message),
);

let said = '';
/** Una comprobación. Con código nuevo se sale: el servicio vuelve a arrancar ya con él. */
async function check(): Promise<void> {
  const result = await update({ approved }).catch((error: unknown) => ({
    did: 'failed' as const,
    why: error instanceof Error ? error.message : 'error desconocido',
  }));
  if (result.did === 'updated') {
    say(
      `✔ Myzum actualizado a ${result.commit.slice(0, 7)}${result.published ? ' y publicado' : ''}.`,
    );
    server.close();
    process.exit(0);
  }
  // Un mismo aviso cada cinco minutos solo ensucia el registro.
  const why = result.did === 'nothing' ? '' : result.why;
  if (why && why !== said) say(`· Sin actualizar: ${why}`);
  said = why;
}

server.listen(port, '127.0.0.1', () => {
  say(`✔ Editando ${basename(file)}: abre http://${HOST}/`);
  if (editor.cvProblem) say(`  ⚠ El CV en PDF no se puede usar: ${editor.cvProblem}.`);
  if (values.auto) {
    const loop = () => void next(check).finally(() => setTimeout(loop, EVERY));
    loop();
    return;
  }
  console.log(`
  ¿Estás en otro ordenador? Deja esto abierto y, en ese ordenador:
      ssh -L ${port}:127.0.0.1:${port} <usuario>@<este equipo>
  Para cerrar: Ctrl + C`);
});
