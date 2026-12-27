import { Hono } from 'hono';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { newRandomId } from './ids.ts';
import { MAX_CONFIG_BYTES } from './page/config-input.ts';
import { securityHeaders } from './security/headers.ts';
import { allowedHostOf, isSafeHost, parseAllowedHosts } from './security/host.ts';

/** Cuerpo de error genérico: nunca lleva mensaje, stack ni datos de la petición. */
export interface ErrorBody {
  error:
    | 'not_found'
    | 'internal'
    | 'misdirected'
    | 'too_large'
    | 'signed_out'
    | 'forbidden'
    | 'slow_down';
  /** Identificador aleatorio para cruzar la respuesta con el log del servidor. */
  errorId?: string;
}

export const NO_STORE = { 'Cache-Control': 'no-store' } as const;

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

/**
 * El primer HTML que exista. Respuesta nueva: de los estáticos solo se copia el cuerpo, ninguna
 * cabecera.
 */
export async function shell(
  env: BaseEnv,
  url: string,
  paths: readonly string[],
): Promise<Response> {
  for (const path of paths) {
    const file = await env.ASSETS.fetch(new URL(path, url));
    if (file.ok && file.body) return new Response(file.body, { headers: SHELL_HEADERS });
  }
  throw new Error('falta la web compilada');
}

/** Lo que necesita cualquier Myzum, tenga o no base de datos (ADR 0027). */
export interface BaseEnv {
  /** La web compilada (ADR 0025). El HTML solo sale por aquí, nunca directo. */
  ASSETS: { fetch: (url: URL) => Promise<Response> };
  /** Hosts permitidos, separados por comas (ADR 0014). Vacío = todo rechazado. */
  ALLOWED_HOSTS?: string;
  /** Dominio propio: solo con él se envía HSTS (ADR 0010). */
  HSTS_HOST?: string;
}

/**
 * Cabeceras, lista blanca de Host, tope de cuerpo, HTML y errores: igual en todos. `shells` da
 * los HTML que se prueban para un slug, por orden; la plataforma usa siempre el genérico. `maxBody`
 * solo lo cambia el editor de tu equipo, que además recibe el PDF del CV (ADR 0032). `limits`, el
 * tope de rutas concretas.
 */
export function createBase<E extends BaseEnv>(
  shells: (slug: string) => readonly string[] = () => ['/index.html'],
  maxBody = MAX_CONFIG_BYTES,
  limits: Readonly<Record<string, number>> = {},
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
    // Un directo que se abre no es una página: ni lleva contenido ni deja tocar sus cabeceras.
    if (c.res.status === 101) return;
    for (const [name, value] of Object.entries(securityHeaders(ctx))) {
      c.res.headers.set(name, value);
    }
  });

  // 3. Ningún cuerpo de petición supera el tope de una config: se corta en el Worker,
  //    antes de leerlo entero o de despertar a un Durable Object.
  const tooLarge = (c: Context) => c.json<ErrorBody>({ error: 'too_large' }, 413, NO_STORE);
  const capped = (maxSize: number) => bodyLimit({ maxSize, onError: tooLarge });
  const [usual, special] = [
    capped(maxBody),
    new Map(Object.entries(limits).map(([path, max]) => [path, capped(max)])),
  ];
  app.use((c, next) => (special.get(c.req.path) ?? usual)(c, next));

  app.get('/health', (c) => c.json({ status: 'ok' }, 200, NO_STORE));

  // El HTML de cualquier página es el mismo y no lleva ningún dato: no consulta si el slug
  // existe, así que no puede revelarlo. Los datos los pide el navegador a /api/p/:slug.
  app.get('/p/:slug', (c) => shell(c.env, c.req.url, shells(c.req.param('slug'))));

  app.notFound(notFound);

  app.onError((err, c) => {
    const errorId = newRandomId();
    // Solo el tipo de error: el mensaje puede contener datos o secretos (regla 8).
    console.error('unhandled_error', { errorId, name: err.name });
    return c.json<ErrorBody>({ error: 'internal', errorId }, 500, NO_STORE);
  });

  return app;
}
