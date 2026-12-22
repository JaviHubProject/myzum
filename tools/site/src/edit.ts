/**
 * `node tools/site/src/edit.ts [local/<nombre>.myzum.yaml]`: abre el editor sobre ese archivo en
 * http://localhost:8788. Escucha solo en este equipo (ADR 0032).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage } from 'node:http';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../../dev-seed/src/seed.ts';
import { MAX_PDF_BYTES } from './document.ts';
import { createEditor, HOST } from './edit-app.ts';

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
if (!loaded.ok) stop(`${basename(file)}:\n    ${loaded.issues.join('\n    ')}`);

const editor = createEditor(file, DIST);

/** El cuerpo entero, o null si pasa del tope. */
async function bodyOf(req: IncomingMessage): Promise<Buffer | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const bytes = chunk as Buffer;
    size += bytes.length;
    if (size > MAX_PDF_BYTES + 1024) return null;
    chunks.push(bytes);
  }
  return Buffer.concat(chunks);
}

const server = createServer((req, res) => {
  void (async () => {
    const method = req.method ?? 'GET';
    const body = await bodyOf(req);
    if (body === null) {
      res.writeHead(413, { 'Content-Type': 'application/json', Connection: 'close' });
      return res.end(JSON.stringify({ why: 'pesa más de 3 MB' }));
    }
    // El host de la dirección sale de la cabecera: la lista blanca lo comprueba después.
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'desconocido'}`);
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (typeof value === 'string') headers.set(name, value);
    }
    const sends = method !== 'GET' && method !== 'HEAD' && body.length > 0;
    const init = { method, headers, ...(sends && { body: new Uint8Array(body) }) };
    const answer = await editor.fetch(new Request(url, init));
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(Buffer.from(await answer.arrayBuffer()));
  })().catch(() => {
    // Una petición mal formada no tumba el editor.
    if (!res.headersSent) res.writeHead(400);
    res.end();
  });
});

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
