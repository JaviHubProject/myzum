/**
 * `node tools/site/src/edit.ts [local/<nombre>.myzum.yaml]`: abre el editor sobre ese archivo en
 * http://localhost:8788. Escucha solo en este equipo (ADR 0032).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../../dev-seed/src/seed.ts';
import { createEditor, HOST } from './edit-app.ts';
import { serverOf } from './edit-server.ts';
import { printable } from './pages.ts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const DIST = join(ROOT, 'apps/web/dist');
const stop = (why: string): never => {
  console.error(`✖ ${why}`);
  process.exit(1);
};

const [asked] = process.argv.slice(2);
const found = readdirSync(join(ROOT, 'local')).filter((f) => f.endsWith('.myzum.yaml'));
if (!asked && found.length > 1) {
  stop(`Hay varias páginas: di cuál.\n    ${found.map((f) => `local/${f}`).join('\n    ')}`);
}
const file = asked ? resolve(asked) : join(ROOT, 'local', found[0] ?? '');
if (!file.endsWith('.myzum.yaml') || !existsSync(file)) stop('No hay ningún local/*.myzum.yaml.');
if (!existsSync(join(DIST, 'index.html'))) stop('Falta la web compilada: `pnpm build:web`.');
const loaded = loadConfig(readFileSync(file, 'utf8'));
if (!loaded.ok) stop(`${basename(file)}:\n    ${loaded.issues.map(printable).join('\n    ')}`);

const editor = createEditor(file, DIST);

const server = serverOf(editor.fetch);
const port = Number(HOST.split(':')[1]);
server.on('error', (e: NodeJS.ErrnoException) =>
  stop(e.code === 'EADDRINUSE' ? 'El editor ya está abierto en otra ventana.' : e.message),
);
server.listen(port, '127.0.0.1', () => {
  console.log(`✔ Editando ${basename(file)}: abre http://${HOST}/`);
  if (editor.cvProblem) console.log(`  ⚠ El CV en PDF no se puede usar: ${editor.cvProblem}.`);
  console.log(`
  ¿Estás en otro ordenador? Deja esto abierto y, en ese ordenador:
      ssh -L ${port}:127.0.0.1:${port} <usuario>@<este equipo>
  Para publicar lo guardado: pnpm site:deploy
  Para cerrar: Ctrl + C`);
});
