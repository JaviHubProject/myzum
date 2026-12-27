/**
 * El editor sobre `local/*.myzum.yaml` (ADR 0032): la misma web y la misma API que la plataforma,
 * pero guarda en un archivo de tu equipo. No sale a internet ni toca Cloudflare.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import { contactsIn } from '@myzum/shared';
import { createBase, NO_STORE } from '../../../apps/worker/src/base.ts';
import type { BaseEnv } from '../../../apps/worker/src/base.ts';
import { parseConfigInput } from '../../../apps/worker/src/page/config-input.ts';
import { loadConfig, toYaml } from '../../dev-seed/src/seed.ts';
import { documentOf, drawPages, MAX_PDF_BYTES, readDocument } from './document.ts';
import type { Document } from './document.ts';
import { HOST } from './edit-server.ts';
import { buildPage, printable, publicText } from './pages.ts';
import { loginsIn, PLATFORM_HEADERS, platformPage } from './platform-page.ts';
import { PLATFORM } from './platform.ts';
import type { Platform } from './platform.ts';
import { readPage } from './release.ts';
import type { Page } from './release.ts';

const ORIGIN = `http://${HOST}`;

const TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

/** Archivos de la web compilada. Solo nombres sencillos: ni `..`, ni barras codificadas. */
function assetsOf(dist: string): BaseEnv['ASSETS'] {
  const read = (path: string): Response => {
    const plain = /^(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*)+$/.test(path) && !path.includes('..');
    const type = TYPES[extname(path)];
    const file = join(dist, path);
    if (!plain || !type || !existsSync(file)) return new Response(null, { status: 404 });
    return new Response(readFileSync(file), { headers: { 'Content-Type': type } });
  };
  return { fetch: (url) => Promise.resolve(read(url.pathname)) };
}

const sha = (text: string): string => createHash('sha256').update(text).digest('hex');

/** Archivo nuevo al lado, con un nombre que nadie ha podido preparar antes. */
function beside(file: string, body: string | Buffer): string {
  const next = `${file}.${randomBytes(8).toString('hex')}.tmp`;
  writeFileSync(next, body, { mode: 0o600, flag: 'wx' });
  return next;
}

/** La versión es la huella del archivo: también cambia si lo editas a mano. */
const revisionOf = (yaml: string): number => parseInt(sha(yaml).slice(0, 7), 16);

const MARK = '# Guardado con el editor de Myzum: ';
/** El archivo lleva la huella de lo que escribió el editor: así se sabe si alguien lo ha tocado. */
const sealed = (body: string): string => `${MARK}${sha(body).slice(0, 16)}\n${body}`;
function untouched(yaml: string): boolean {
  const end = yaml.indexOf('\n');
  return end > 0 && sealed(yaml.slice(end + 1)) === yaml;
}

/** El CV tal y como se publicaría, con sus páginas pintadas. */
interface Cv {
  doc: Extract<Document, { ok: true }>;
  pdf: Buffer;
  sheets: Buffer[];
}
function openCv(pdf: string): Cv | { why: string } | null {
  if (!existsSync(pdf)) return null;
  const dir = mkdtempSync(join(tmpdir(), 'myzum-editor-'));
  try {
    const copy = join(dir, 'cv.pdf');
    const doc = readDocument(pdf, copy);
    if (!doc.ok) return { why: doc.why };
    const sheet = (n: number) => join(dir, `${n}.png`);
    if (!drawPages(copy, doc.pages, sheet)) return { why: 'no se han podido pintar sus páginas' };
    const sheets = Array.from({ length: doc.pages }, (_, i) => readFileSync(sheet(i + 1)));
    return { doc, pdf: readFileSync(copy), sheets };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Quien publica lo que se edita. Sin él, el editor solo guarda. */
export interface Publisher {
  /** Cómo va lo último que se pidió. */
  state: () => 'idle' | 'working' | 'failed';
  /** Esta página, tal cual, es la que hay en internet. */
  current: (page: Page) => boolean;
  start: (page: Page) => void;
}

/** Lo que se va a poder leer en internet si se publica una página. */
function outgoing({
  name,
  yaml,
  pdf,
}: Page): { text: string[]; pdf: 'none' | 'read' | 'blind' } | { why: string } {
  const built = buildPage(yaml.toString('utf8'));
  if (!built.ok) return { why: 'la página guardada no es válida' };
  const text = publicText(built.page);
  if (!pdf) return { text, pdf: 'none' };
  const dir = mkdtempSync(join(tmpdir(), 'myzum-editor-'));
  try {
    const file = join(dir, documentOf(name));
    writeFileSync(file, pdf, { mode: 0o600 });
    const doc = readDocument(file, join(dir, 'copia.pdf'));
    if (!doc.ok) return { why: `el PDF ${doc.why}` };
    const inside = doc.text.split(/[\n\f]/).filter((line) => line.trim());
    return { text: [...text, ...inside], pdf: inside.length ? 'read' : 'blind' };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** `file` es el `.myzum.yaml` que se edita; `dist`, la web compilada. */
export function createEditor(
  file: string,
  dist: string,
  publisher?: Publisher,
  platform?: Platform,
) {
  const env = { ASSETS: assetsOf(dist), ALLOWED_HOSTS: HOST };
  const csrf = randomBytes(32).toString('hex');
  const pdf = documentOf(file);
  let cv = openCv(pdf);
  const cvFile = () =>
    cv && 'doc' in cv ? { pages: cv.doc.pages, contacts: cv.doc.contacts } : null;

  const app = createBase(undefined, MAX_PDF_BYTES + 1024);
  /** Lo que cambia algo solo se admite desde esta misma web, con el token de este arranque. */
  const ours = (origin: string | undefined, token: string | undefined): boolean => {
    const [a, b] = [Buffer.from(token ?? ''), Buffer.from(csrf)];
    return origin === ORIGIN && a.length === b.length && timingSafeEqual(a, b);
  };
  app.use('/api/my/*', async (c, next) => {
    const free = c.req.method === 'GET';
    if (!free && !ours(c.req.header('Origin'), c.req.header('X-Myzum-CSRF'))) {
      return c.json({ error: 'forbidden' }, 403, NO_STORE);
    }
    return next();
  });

  const read = () => {
    const yaml = readFileSync(file, 'utf8');
    return { revision: revisionOf(yaml), loaded: loadConfig(yaml) };
  };

  app.get('/', (c) => c.redirect('/editar', 302));
  app.get('/editar', async (c) => {
    const page = await env.ASSETS.fetch(new URL('/index.html', c.req.url));
    return c.body(await page.arrayBuffer(), 200, {
      'Content-Type': 'text/html; charset=utf-8',
      ...NO_STORE,
    });
  });
  app.get('/assets/*', async (c) => {
    const res = await env.ASSETS.fetch(new URL(c.req.url));
    if (!res.ok) return c.notFound();
    return c.body(await res.arrayBuffer(), 200, {
      'Content-Type': res.headers.get('Content-Type') ?? '',
    });
  });

  app.get('/api/me', (c) => {
    const { loaded } = read();
    const user = loaded.ok ? { login: loaded.ownerLogin, csrf, slug: loaded.slug } : null;
    const publish = publisher !== undefined;
    return c.json(
      { canSignIn: false, user, local: true, publish, platform: platform !== undefined },
      200,
      NO_STORE,
    );
  });
  app.get('/api/my/page', (c) => {
    const { revision, loaded } = read();
    const config = loaded.ok ? parseConfigInput(loaded.json) : null;
    if (!config?.ok) return c.json({ error: 'invalid' }, 500, NO_STORE);
    return c.json({ revision, config: config.config, cvFile: cvFile() }, 200, NO_STORE);
  });
  app.put('/api/my/page', async (c) => {
    const input = parseConfigInput(await c.req.text());
    if (!input.ok) {
      return c.json({ error: 'invalid', issues: input.issues ?? [] }, 400, NO_STORE);
    }
    if (c.req.header('If-Match') !== `"${read().revision}"`) {
      return c.json({ error: 'stale' }, 409, NO_STORE);
    }
    const yaml = sealed(toYaml(input.config));
    // Lo que escribiste a mano, con sus comentarios, se guarda aparte cada vez; y la última versión
    // del editor, también.
    const when = new Date().toISOString().slice(0, 19).replaceAll(':', '-');
    if (!untouched(readFileSync(file, 'utf8'))) copyFileSync(file, `${file}.a-mano-${when}`);
    copyFileSync(file, `${file}.anterior`);
    renameSync(beside(file, yaml), file);
    return c.json({ revision: revisionOf(yaml) }, 200, NO_STORE);
  });

  /** Lo último que se ha enseñado, en bytes. Es lo único que se puede publicar. */
  let offer: { id: string; page: Page } | null = null;
  app.get('/api/my/publish', (c) => {
    if (!publisher) return c.notFound();
    return c.json({ state: publisher.state() }, 200, NO_STORE);
  });
  app.post('/api/my/publish/offer', (c) => {
    if (!publisher) return c.notFound();
    const page = readPage(file);
    const out = outgoing(page);
    offer = 'why' in out ? null : { id: randomBytes(16).toString('hex'), page };
    if ('why' in out || !offer) {
      const why = 'why' in out ? printable(out.why) : '';
      return c.json({ error: 'invalid', why }, 400, NO_STORE);
    }
    const text = out.text.map(printable).filter((line) => line.trim());
    const contacts = text.some((line) => contactsIn(line).length > 0);
    const current = publisher.current(page);
    return c.json({ id: offer.id, current, text, contacts, pdf: out.pdf }, 200, NO_STORE);
  });
  app.post('/api/my/publish', (c) => {
    if (!publisher) return c.notFound();
    if (publisher.state() === 'working') return c.json({ error: 'busy' }, 409, NO_STORE);
    if (!offer || c.req.header('If-Match') !== `"${offer.id}"`) {
      return c.json({ error: 'stale' }, 409, NO_STORE);
    }
    const { page } = offer;
    offer = null;
    publisher.start(page);
    return c.json({ state: 'working' }, 202, NO_STORE);
  });

  app.put('/api/my/cv', async (c) => {
    const next = beside(pdf, Buffer.from(await c.req.arrayBuffer()));
    const opened = openCv(next);
    if (!opened || 'why' in opened) {
      rmSync(next, { force: true });
      return c.json({ error: 'invalid', why: opened?.why ?? 'está vacío' }, 400, NO_STORE);
    }
    if (existsSync(pdf)) copyFileSync(pdf, `${pdf}.anterior`);
    renameSync(next, pdf);
    cv = opened;
    return c.json({ cvFile: cvFile() }, 200, NO_STORE);
  });
  app.delete('/api/my/cv', (c) => {
    if (existsSync(pdf)) renameSync(pdf, `${pdf}.anterior`);
    cv = null;
    return c.json({ cvFile: null }, 200, NO_STORE);
  });

  if (platform) {
    app.get(PLATFORM, (c) => {
      const { loaded } = read();
      const html = platformPage(platform, { csrf, slug: loaded.ok ? loaded.slug : '' });
      return c.html(html, 200, NO_STORE);
    });
    // La vuelta de GitHub. Lo que la autoriza es el `state`, que solo se ha dado a esta página.
    app.get(`${PLATFORM}/github`, (c) => {
      if (!platform.finish(c.req.query('code'), c.req.query('state'))) {
        platform.refuse('GitHub ha vuelto tarde, o no era la vuelta que se esperaba.');
      }
      return c.redirect(PLATFORM, 303);
    });
    app.post(`${PLATFORM}/:what`, async (c) => {
      const form = new URLSearchParams(await c.req.text());
      if (!ours(c.req.header('Origin'), form.get('csrf') ?? '')) {
        return c.json({ error: 'forbidden' }, 403, NO_STORE);
      }
      const what = c.req.param('what');
      if (what === 'preparar') platform.prepare();
      else if (what === 'reintentar') platform.retry();
      else if (what === 'personas') {
        const names = loginsIn(form.get('people') ?? '');
        if ('why' in names) platform.refuse(names.why);
        else platform.letIn(names, form.get('open') === 'si');
      } else return c.notFound();
      return c.redirect(PLATFORM, 303);
    });
  }

  // Ver el resultado como lo vería quien visita, con la misma proyección (ADR 0002).
  app.get('/api/p/:slug', (c) => {
    const built = buildPage(readFileSync(file, 'utf8'));
    if (!built.ok || built.page.page.slug !== c.req.param('slug')) return c.notFound();
    const own = cvFile();
    if (own) built.page.page.cvFile = { pages: own.pages };
    return c.json(built.page, 200, NO_STORE);
  });
  app.get('/cv/:slug/:file', (c) => {
    if (!cv || !('doc' in cv)) return c.notFound();
    const name = c.req.param('file');
    if (name === 'cv.pdf') {
      const as = { 'Content-Disposition': `attachment; filename="${basename(pdf)}"` };
      return c.body(new Uint8Array(cv.pdf), 200, {
        'Content-Type': 'application/pdf',
        ...as,
        ...NO_STORE,
      });
    }
    const sheet = cv.sheets[Number(/^([1-4])\.png$/.exec(name)?.[1]) - 1];
    if (!sheet) return c.notFound();
    return c.body(new Uint8Array(sheet), 200, { 'Content-Type': 'image/png', ...NO_STORE });
  });

  return {
    fetch: async (request: Request): Promise<Response> => {
      const res = await app.fetch(request, env);
      const { pathname } = new URL(request.url);
      if (platform && pathname === PLATFORM && res.ok) {
        for (const [k, v] of Object.entries(PLATFORM_HEADERS)) res.headers.set(k, v);
      }
      return res;
    },
    /** Por qué no se puede usar el PDF que hay, si no se puede. */
    cvProblem: cv && 'why' in cv ? cv.why : null,
  };
}
