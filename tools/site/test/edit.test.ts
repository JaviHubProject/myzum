import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createEditor } from '../src/edit-app.ts';
import { MAX_BODY, serverOf } from '../src/edit-server.ts';
import type { Page } from '../src/release.ts';

const DEMO = readFileSync(
  fileURLToPath(new URL('../../../examples/demo.myzum.yaml', import.meta.url)),
  'utf8',
);
const dir = mkdtempSync(join(tmpdir(), 'myzum-edit-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const file = join(dir, 'ada.myzum.yaml');
const dist = join(dir, 'dist');
mkdirSync(join(dist, 'assets'), { recursive: true });
writeFileSync(join(dist, 'index.html'), '<!doctype html>editor');
writeFileSync(join(dist, 'assets/a.js'), 'x');
writeFileSync(join(dir, 'secreto.txt'), 'CANARY');

const copies = () => readdirSync(dir).filter((f) => /\.(?:anterior|a-mano-.*|tmp)$/.test(f));
const byHand = () => copies().filter((f) => f.includes('.a-mano-'));

let editor = createEditorOn(DEMO);
function createEditorOn(yaml: string) {
  writeFileSync(file, yaml);
  return createEditor(file, dist);
}
beforeEach(() => {
  for (const f of copies()) rmSync(join(dir, f), { force: true });
  editor = createEditorOn(DEMO);
});

const ORIGIN = 'http://localhost:8788';
const call = (path: string, init: RequestInit = {}, origin = ORIGIN) =>
  editor.fetch(new Request(`${origin}${path}`, init));
const json = async <T>(path: string) => (await (await call(path)).json()) as T;
interface Mine {
  revision: number;
  config: { page: { title: { es: string }; slug: string }; projects: { name: string }[] };
}
const csrf = async () => (await json<{ user: { csrf: string } }>('/api/me')).user.csrf;
const save = async (config: unknown, revision: number, headers: Record<string, string> = {}) =>
  call('/api/my/page', {
    method: 'PUT',
    headers: {
      Origin: ORIGIN,
      'X-Myzum-CSRF': await csrf(),
      'If-Match': `"${revision}"`,
      ...headers,
    },
    body: JSON.stringify(config),
  });

describe('editor en tu equipo', () => {
  it('lee, guarda en el archivo y conserva el que escribiste a mano', async () => {
    const mine = await json<Mine>('/api/my/page');
    mine.config.page.title.es = 'Título nuevo';
    const res = await save(mine.config, mine.revision);
    expect(res.status).toBe(200);
    expect(readFileSync(file, 'utf8')).toContain('Título nuevo');
    expect(byHand()).toHaveLength(1);
    expect(readFileSync(join(dir, byHand()[0]!), 'utf8')).toBe(DEMO);
    const again = await json<Mine>('/api/my/page');
    expect(again.revision).toBe(((await res.json()) as { revision: number }).revision);
    expect(again.config).toEqual(mine.config);
    // Guardar otra vez no hace más copias: lo que había ya era del editor.
    again.config.page.title.es = 'Otro';
    expect((await save(again.config, again.revision)).status).toBe(200);
    expect(byHand()).toHaveLength(1);
    expect(readFileSync(`${file}.anterior`, 'utf8')).toContain('Título nuevo');
    expect(copies().filter((f) => f.endsWith('.tmp'))).toEqual([]);
  });

  it('si lo retocas a mano después de usar el editor, eso también se conserva', async () => {
    const first = await json<Mine>('/api/my/page');
    await save(first.config, first.revision);
    for (const f of byHand()) rmSync(join(dir, f));
    writeFileSync(file, `${readFileSync(file, 'utf8')}# mi nota\n`);
    const second = await json<Mine>('/api/my/page');
    expect((await save(second.config, second.revision)).status).toBe(200);
    expect(readFileSync(file, 'utf8')).not.toContain('# mi nota');
    expect(readFileSync(join(dir, byHand()[0]!), 'utf8')).toContain('# mi nota');
  });

  it('no pisa lo que se ha cambiado a mano mientras tanto', async () => {
    const mine = await json<Mine>('/api/my/page');
    writeFileSync(file, `${DEMO}\n# otra cosa\n`);
    const res = await save(mine.config, mine.revision);
    expect(res.status).toBe(409);
    expect(readFileSync(file, 'utf8')).toContain('# otra cosa');
  });

  it('una config que no vale no toca el archivo y dice dónde está el fallo', async () => {
    const mine = await json<Mine>('/api/my/page');
    mine.config.page.slug = 'X y';
    const res = await save(mine.config, mine.revision);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ issues: [{ path: 'page.slug' }] });
    expect(readFileSync(file, 'utf8')).toBe(DEMO);
  });

  it('solo escribe si lo pide esta web: ni otra página, ni sin token', async () => {
    const mine = await json<Mine>('/api/my/page');
    const bad = [
      { Origin: 'http://malo.example' },
      { Origin: 'http://localhost:3000' },
      { 'X-Myzum-CSRF': '' },
      { 'X-Myzum-CSRF': 'f'.repeat(64) },
    ];
    for (const headers of bad) {
      expect((await save(mine.config, mine.revision, headers)).status).toBe(403);
    }
    for (const method of ['PUT', 'DELETE']) {
      expect((await call('/api/my/cv', { method })).status).toBe(403);
    }
    expect(readFileSync(file, 'utf8')).toBe(DEMO);
  });

  it('otro nombre de host no entra: una web que apunte aquí su dominio no lee nada', async () => {
    for (const origin of ['http://malo.example:8788', 'http://127.0.0.1:8788']) {
      expect((await call('/api/me', {}, origin)).status).toBe(421);
    }
  });

  it('sirve la web con las cabeceras de siempre y nada de fuera de su carpeta', async () => {
    const page = await call('/editar');
    expect(await page.text()).toContain('editor');
    expect(page.headers.get('content-security-policy')).toContain("trusted-types 'none'");
    expect((await call('/assets/a.js')).status).toBe(200);
    for (const path of [
      '/assets/../../secreto.txt',
      '/assets/%2e%2e/%2e%2e/secreto.txt',
      '/assets/..%2f..%2fsecreto.txt',
      '/assets/',
      '/ada.myzum.yaml',
    ]) {
      const res = await call(path);
      expect(res.status, path).toBe(404);
      expect(await res.text()).not.toContain('CANARY');
    }
  });

  it('un PDF que no lo es se rechaza, y no deja nada', async () => {
    const res = await call('/api/my/cv', {
      method: 'PUT',
      headers: { Origin: ORIGIN, 'X-Myzum-CSRF': await csrf() },
      body: '<html>',
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ why: 'no es un PDF' });
    expect(existsSync(join(dir, 'ada.cv.pdf'))).toBe(false);
    expect(copies()).toEqual([]);
    expect((await call('/cv/ada/cv.pdf')).status).toBe(404);
  });

  it('sin quien publique, no hay nada que publicar', async () => {
    expect(await json('/api/me')).toMatchObject({ publish: false });
    expect((await call('/api/my/publish')).status).toBe(404);
  });

  it('publica los bytes que se han enseñado, aunque el archivo cambie después', async () => {
    const out: Page[] = [];
    let state: 'idle' | 'working' = 'idle';
    const shown = DEMO.replace(/^( +)name: .*/m, '$1name: Llámame al 600 123 456');
    writeFileSync(file, shown);
    editor = createEditor(file, dist, {
      state: () => state,
      current: () => false,
      start: (page) => {
        out.push(page);
        state = 'working';
      },
    });
    const token = await csrf();
    const post = (path: string, headers: Record<string, string> = {}) =>
      call(path, {
        method: 'POST',
        headers: { Origin: ORIGIN, 'X-Myzum-CSRF': token, ...headers },
      });
    const publish = async (id: string, headers: Record<string, string> = {}) =>
      (await post('/api/my/publish', { 'If-Match': `"${id}"`, ...headers })).status;

    expect(await publish('')).toBe(409);
    const res = await post('/api/my/publish/offer');
    const offer = (await res.json()) as {
      id: string;
      text: string[];
      contacts: boolean;
      pdf: string;
    };
    expect(offer).toMatchObject({ contacts: true, pdf: 'none' });
    expect(offer.text.join('\n')).toContain('600 123 456');

    expect(await publish(offer.id, { Origin: 'http://malo.example' })).toBe(403);
    expect(await publish(offer.id, { 'X-Myzum-CSRF': 'x' })).toBe(403);
    expect(await publish('otra')).toBe(409);
    expect(out).toEqual([]);

    // Entre enseñar y aceptar cambian los dos archivos: sale lo enseñado.
    writeFileSync(file, DEMO.replace(/^( +)name: .*/m, '$1name: Un borrador'));
    writeFileSync(join(dir, 'ada.cv.pdf'), 'otro PDF');
    expect(await publish(offer.id)).toBe(202);
    expect(out).toHaveLength(1);
    expect(out[0]!.yaml.toString()).toBe(shown);
    expect(out[0]!.pdf).toBeNull();
    // Mientras se publica, no se acepta otra; y una oferta vale una sola vez.
    expect(await publish(offer.id)).toBe(409);
    state = 'idle';
    expect(await publish(offer.id)).toBe(409);
    expect(out).toHaveLength(1);
    // Un PDF que no vale no se ofrece: se dice por qué.
    const bad = await post('/api/my/publish/offer');
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ why: 'el PDF no es un PDF' });
    rmSync(join(dir, 'ada.cv.pdf'));
  });

  it('la vista de visita usa la proyección pública', async () => {
    const { config } = await json<Mine>('/api/my/page');
    const page = await json<Record<string, unknown>>(`/api/p/${config.page.slug}`);
    expect(JSON.stringify(page)).not.toMatch(/ownerLogin|repoId|sources/);
    expect((await call('/api/p/otra')).status).toBe(404);
  });
});

describe('servidor del editor, con peticiones de red', () => {
  const server = serverOf((r) => editor.fetch(r));
  beforeAll(() => new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok)));
  afterAll(() => void server.close());

  /** `path` tal cual: `fetch` la arreglaría antes de enviarla. */
  const raw = (path: string, host: string, body?: Buffer, headers: Record<string, string> = {}) =>
    new Promise<{ status: number; text: string }>((ok, fail) => {
      const { port } = server.address() as AddressInfo;
      const method = body ? 'PUT' : 'GET';
      const req = request(
        { host: '127.0.0.1', port, path, method, headers: { Host: host, ...headers } },
        (res) => {
          let text = '';
          res.on('data', (d: Buffer) => (text += d.toString()));
          res.on('end', () => ok({ status: res.statusCode ?? 0, text }));
        },
      );
      req.on('error', fail);
      req.end(body);
    });

  it('responde a su dirección', async () => {
    const res = await raw('/api/me', 'localhost:8788');
    expect(res.status).toBe(200);
    expect(res.text).toContain('csrf');
  });

  it('un dominio ajeno que apunta aquí no lee nada, ni con direcciones preparadas', async () => {
    const paths = [
      '/api/me',
      '//localhost:8788/api/me',
      '//malo.example:8788//localhost:8788/api/me',
      'http://localhost:8788/api/me',
      '/\\localhost:8788/api/me',
    ];
    for (const path of paths) {
      const res = await raw(path, 'malo.example:8788');
      expect(res.status, path).toBe(421);
      expect(res.text).not.toContain('csrf');
    }
    for (const path of paths.slice(1, 4)) {
      expect((await raw(path, 'localhost:8788')).status, path).toBe(404);
    }
  });

  it('un cuerpo enorme se rechaza diciendo por qué, declare o no su tamaño', async () => {
    const big = Buffer.alloc(MAX_BODY + 1);
    for (const headers of [{}, { 'Transfer-Encoding': 'chunked' }]) {
      const res = await raw('/api/my/cv', 'localhost:8788', big, headers).catch(() => null);
      // Según el momento, el corte llega antes que la respuesta: lo que nunca puede es aceptarse.
      if (res) expect(res).toMatchObject({ status: 413 });
    }
    expect((await raw('/api/me', 'localhost:8788')).status).toBe(200);
  });
});
