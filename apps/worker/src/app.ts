import { Hono } from 'hono';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { pageIdBySlug } from './db/index.ts';
import { newRandomId } from './ids.ts';
import { MAX_CONFIG_BYTES } from './page/config-input.ts';
import { pageStub } from './page/page-stub.ts';
import type { PageDO } from './page/page-do.ts';
import { securityHeaders } from './security/headers.ts';
import { allowedHostOf, isSafeHost, parseAllowedHosts } from './security/host.ts';

/** Bindings del Worker. Se irán añadiendo en cada PR de M2 (D1, PageDO). */
export interface Env {
  /** Índice global (ADR 0001). */
  DB: D1Database;
  /** Un Durable Object por página. Solo se usa a través de page-stub.ts (ESLint). */
  PAGE: DurableObjectNamespace<PageDO>;
  /** La web compilada (ADR 0025). El HTML solo sale por aquí, nunca directo. */
  ASSETS: Fetcher;
  /** Hosts permitidos, separados por comas (ADR 0014). Vacío = todo rechazado. */
  ALLOWED_HOSTS?: string;
  /** Dominio propio: solo con él se envía HSTS (ADR 0010). */
  HSTS_HOST?: string;
}

/** Cuerpo de error genérico: nunca lleva mensaje, stack ni datos de la petición. */
export interface ErrorBody {
  error: 'not_found' | 'internal' | 'misdirected' | 'too_large';
  /** Identificador aleatorio para cruzar la respuesta con el log del servidor. */
  errorId?: string;
}

const NO_STORE = { 'Cache-Control': 'no-store' } as const;

/**
 * Solo en el navegador del visitante, nunca en una caché compartida (ADR 0015): desde M3
 * la respuesta depende del modo. Un proyecto recién ocultado puede verse hasta 60 s.
 */
export const PUBLIC_PAGE_CACHE = { 'Cache-Control': 'private, max-age=60' } as const;

/** El HTML se revalida siempre: apunta a los archivos con hash de la última versión. */
const SHELL_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-cache',
} as const;

/** La respuesta 404 genérica: la misma para cualquier cosa que no exista o no se revele. */
export const notFound = (c: Context) => c.json<ErrorBody>({ error: 'not_found' }, 404, NO_STORE);

/** Lo que necesita cualquier Myzum, tenga o no base de datos (ADR 0027). */
export type BaseEnv = Pick<Env, 'ASSETS' | 'ALLOWED_HOSTS' | 'HSTS_HOST'>;

/**
 * Cabeceras, lista blanca de Host, tope de cuerpo, HTML y errores: igual en todos. `shells` da
 * los HTML que se prueban para un slug, por orden; la plataforma usa siempre el genérico.
 */
export function createBase<E extends BaseEnv>(
  shells: (slug: string) => readonly string[] = () => ['/index.html'],
) {
  const app = new Hono<{ Bindings: E; Variables: { host: string } }>();

  // 1. Cabeceras de seguridad en TODAS las respuestas, también 404, 421 y 500.
  // 2. Lista blanca de Host: lo que no está, 421 antes de tocar ninguna ruta.
  app.use(async (c, next) => {
    const url = new URL(c.req.url);
    const host = allowedHostOf(url, parseAllowedHosts(c.env.ALLOWED_HOSTS));
    const hsts = c.env.HSTS_HOST?.trim().toLowerCase() ?? '';
    const ctx = {
      host,
      secure: url.protocol === 'https:',
      hstsHost: isSafeHost(hsts) ? hsts : null,
    };
    if (host === null) {
      c.res = c.json<ErrorBody>({ error: 'misdirected' }, 421, NO_STORE);
    } else {
      c.set('host', host);
      await next();
    }
    for (const [name, value] of Object.entries(securityHeaders(ctx))) {
      c.res.headers.set(name, value);
    }
  });

  // 3. Ningún cuerpo de petición supera el tope de una config: se corta en el Worker,
  //    antes de leerlo entero o de despertar a un Durable Object.
  app.use(
    bodyLimit({
      maxSize: MAX_CONFIG_BYTES,
      onError: (c) => c.json<ErrorBody>({ error: 'too_large' }, 413, NO_STORE),
    }),
  );

  app.get('/health', (c) => c.json({ status: 'ok' }, 200, NO_STORE));

  // El HTML de cualquier página es el mismo y no lleva ningún dato: no consulta si el slug
  // existe, así que no puede revelarlo. Los datos los pide el navegador a /api/p/:slug.
  // Respuesta nueva: de los estáticos solo se copia el cuerpo, ninguna cabecera.
  app.get('/p/:slug', async (c) => {
    for (const path of shells(c.req.param('slug'))) {
      const shell = await c.env.ASSETS.fetch(new URL(path, c.req.url));
      if (shell.ok && shell.body) return c.body(shell.body, 200, SHELL_HEADERS);
    }
    throw new Error('falta la web compilada');
  });

  app.notFound(notFound);

  app.onError((err, c) => {
    const errorId = newRandomId();
    // Solo el tipo de error: el mensaje puede contener datos o secretos (regla 8).
    console.error('unhandled_error', { errorId, name: err.name });
    return c.json<ErrorBody>({ error: 'internal', errorId }, 500, NO_STORE);
  });

  return app;
}

/** La plataforma completa: páginas en Durable Objects, con su índice en D1. */
export function createApp() {
  const app = createBase<Env>();

  // Página pública. Slug inexistente, reservado o inválido, página sin config o con una
  // config que ya no vale: la MISMA respuesta que cualquier ruta desconocida. Solo lee.
  // El modo de visita lo decide el servidor; ningún parámetro del cliente lo cambia.
  app.get('/api/p/:slug', async (c) => {
    const id = await pageIdBySlug(c.env.DB, c.req.param('slug'));
    const page = id && (await pageStub(c.env, id).getPublicPage());
    if (!page) return notFound(c);
    return c.json(page, 200, PUBLIC_PAGE_CACHE);
  });

  return app;
}
