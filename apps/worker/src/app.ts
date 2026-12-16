import { Hono } from 'hono';

/** Bindings del Worker. Se irán añadiendo en cada PR de M2 (D1, PageDO). */
export type Env = Record<string, never>;

/** Cuerpo de error genérico: nunca lleva mensaje, stack ni datos de la petición. */
export interface ErrorBody {
  error: 'not_found' | 'internal';
  /** Identificador aleatorio para cruzar la respuesta con el log del servidor. */
  errorId?: string;
}

const NO_STORE = { 'Cache-Control': 'no-store' } as const;

/** Identificador opaco de 128 bits para correlacionar un error con su log. */
function newErrorId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function createApp() {
  const app = new Hono<{ Bindings: Env }>();

  app.get('/health', (c) => c.json({ status: 'ok' }, 200, NO_STORE));

  app.notFound((c) => c.json<ErrorBody>({ error: 'not_found' }, 404, NO_STORE));

  app.onError((err, c) => {
    const errorId = newErrorId();
    // Solo el tipo de error: el mensaje puede contener datos o secretos (regla 8).
    console.error('unhandled_error', { errorId, name: err.name });
    return c.json<ErrorBody>({ error: 'internal', errorId }, 500, NO_STORE);
  });

  return app;
}
