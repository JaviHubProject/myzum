import { inviteCode, LIVE_PROTOCOL, liveRequest } from '@myzum/shared';
import type { PageId } from '@myzum/shared';
import type { Hono } from 'hono';
import { isInvited, originOf } from '../auth/routes.ts';
import { sha256Hex } from '../auth/tokens.ts';
import type { Env } from '../app.ts';
import { NO_STORE, notFound } from '../base.ts';
import type { ErrorBody } from '../base.ts';
import { ownedPageBySlug } from '../db/index.ts';
import { openLive, pageStub } from '../page/page-stub.ts';

type App = Hono<{ Bindings: Env; Variables: { host: string } }>;

/**
 * Ver eventos reales con un código (ADR 0035). El código llega en el cuerpo o en una cabecera, nunca
 * en la dirección (ADR 0004), y de aquí solo pasa su SHA-256. Un código mal escrito, caducado,
 * anulado o de otra página da la misma respuesta.
 */
export function addLiveRoutes(app: App): void {
  /** Comprueba el código y cuenta cómo está todo. También sirve de respaldo si no hay WebSocket. */
  app.post('/api/p/:slug/live', async (c) => {
    const input = liveRequest.safeParse(await c.req.json().catch(() => null));
    // Con otra forma no puede ser un código: no se despierta a ninguna página.
    if (!input.success) return c.json<ErrorBody>({ error: 'forbidden' }, 403, NO_STORE);
    const id = await livePage(c.env, c.req.param('slug'));
    if (!id) return notFound(c);
    const state = await pageStub(c.env, id).getLive(await sha256Hex(input.data.code));
    if (state === 'no_page') return notFound(c);
    if (state === 'no_code') return c.json<ErrorBody>({ error: 'forbidden' }, 403, NO_STORE);
    return c.json(state, 200, NO_STORE);
  });

  app.get('/api/p/:slug/live', async (c) => {
    if (c.req.header('Upgrade')?.toLowerCase() !== 'websocket') return notFound(c);
    const [protocol, code, ...rest] = (c.req.header('Sec-WebSocket-Protocol') ?? '')
      .split(',')
      .map((p) => p.trim());
    const known = inviteCode.safeParse(code);
    const ours = c.req.header('Origin') === originOf(c);
    if (!ours || protocol !== LIVE_PROTOCOL || !known.success || rest.length) {
      return c.json<ErrorBody>({ error: 'forbidden' }, 403, NO_STORE);
    }
    const id = await livePage(c.env, c.req.param('slug'));
    if (!id) return notFound(c);
    const res = await openLive(c.env, id, await sha256Hex(known.data));
    if (res.webSocket) return res;
    if (res.status === 404) return notFound(c);
    // Está lleno: que lo intente preguntando de vez en cuando.
    if (res.status === 429) return c.body(null, 429, NO_STORE);
    return c.json<ErrorBody>({ error: 'forbidden' }, 403, NO_STORE);
  });
}

/** Si su dueño ya no está invitado, tampoco puede anular sus códigos: dejan de valer todos. */
async function livePage(env: Env, slug: string): Promise<PageId | null> {
  const page = await ownedPageBySlug(env.DB, slug);
  return page && isInvited(env, page.ownerId) ? page.id : null;
}
