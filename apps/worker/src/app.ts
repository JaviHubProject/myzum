import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { newRandomId } from './ids.ts';
import { MAX_CONFIG_BYTES } from './page/config-input.ts';
import type { PageDO } from './page/page-do.ts';
import { securityHeaders } from './security/headers.ts';
import { allowedHostOf, isSafeHost, parseAllowedHosts } from './security/host.ts';

/** Bindings del Worker. Se irán añadiendo en cada PR de M2 (D1, PageDO). */
export interface Env {
  /** Índice global (ADR 0001). */
  DB: D1Database;
  /** Un Durable Object por página. Solo se usa a través de page-stub.ts (ESLint). */
  PAGE: DurableObjectNamespace<PageDO>;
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

export function createApp() {
  const app = new Hono<{ Bindings: Env; Variables: { host: string } }>();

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

  app.notFound((c) => c.json<ErrorBody>({ error: 'not_found' }, 404, NO_STORE));

  app.onError((err, c) => {
    const errorId = newRandomId();
    // Solo el tipo de error: el mensaje puede contener datos o secretos (regla 8).
    console.error('unhandled_error', { errorId, name: err.name });
    return c.json<ErrorBody>({ error: 'internal', errorId }, 500, NO_STORE);
  });

  return app;
}
