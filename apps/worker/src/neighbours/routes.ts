import { githubLogin, reportRequest } from '@myzum/shared';
import type { Context, Hono } from 'hono';
import type { Env } from '../app.ts';
import { originOf, ownerOf, sessionOf } from '../auth/routes.ts';
import { NO_STORE, notFound, PUBLIC_PAGE_CACHE } from '../base.ts';
import type { ErrorBody } from '../base.ts';
import { sameText } from '../auth/tokens.ts';
import { anyPageBySlug, pageIdBySlug } from '../db/index.ts';
import { markOf, neighbours, report, reported, setBlocked, toModerate } from '../db/neighbours.ts';
import { pageStub } from '../page/page-stub.ts';

type App = Hono<{ Bindings: Env; Variables: { host: string } }>;
type Ctx = Context<{ Bindings: Env; Variables: { host: string } }>;

/** Quien modera, por id numérico de GitHub. Vacío: nadie. */
export const isAdmin = (env: Env, githubUserId: number): boolean =>
  (env.ADMIN_GITHUB_IDS ?? '').split(',').some((id) => id.trim() === String(githubUserId));

/** Explorar, denunciar y moderar (ADR 0037). */
export function addNeighbourRoutes(app: App): void {
  // Quién lleva esta instancia, para el aviso de privacidad.
  app.get('/api/about', (c) => {
    const login = githubLogin.safeParse(c.env.OPERATOR_LOGIN);
    const operator = login.success
      ? { name: login.data, url: `https://github.com/${login.data}` }
      : null;
    return c.json({ operator }, 200, PUBLIC_PAGE_CACHE);
  });

  app.get('/api/explore', async (c) =>
    c.json({ pages: await neighbours(c.env.DB) }, 200, PUBLIC_PAGE_CACHE),
  );

  // Responde lo mismo exista o no la página: denunciar no sirve para averiguarlo.
  app.post('/api/p/:slug/report', async (c) => {
    if (c.req.header('Origin') !== originOf(c)) {
      return c.json<ErrorBody>({ error: 'forbidden' }, 403, NO_STORE);
    }
    const input = reportRequest.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return c.json({ error: 'invalid' }, 400, NO_STORE);
    const page = await pageIdBySlug(c.env.DB, c.req.param('slug'));
    if (page) await report(c.env.DB, page, input.data.reason, Date.now());
    return c.body(null, 204, NO_STORE);
  });

  // Para quien no modera, esto no existe.
  app.get('/api/admin/pages', async (c) => {
    const session = await sessionOf(c);
    if (!session || !isAdmin(c.env, session.githubUserId)) return notFound(c);
    return c.json({ pages: await reported(c.env.DB, Date.now()) }, 200, NO_STORE);
  });
  app.get('/api/admin/pages/:slug', async (c) => {
    const session = await sessionOf(c);
    if (!session || !isAdmin(c.env, session.githubUserId)) return notFound(c);
    const page = await toModerate(c.env.DB, c.req.param('slug'));
    return page ? c.json(page, 200, NO_STORE) : notFound(c);
  });
  app.put('/api/admin/pages/:slug/blocked', (c) => block(c, true));
  app.delete('/api/admin/pages/:slug/blocked', (c) => block(c, false));
}

/**
 * Retirar una página la quita de todas partes. Su dueño la conserva y puede borrarla. `If-Match` dice
 * cuál se ha visto: si mientras tanto la dirección ha pasado a otra, no se toca nada.
 */
async function block(c: Ctx, blocked: boolean): Promise<Response> {
  const session = await sessionOf(c);
  if (!session || !isAdmin(c.env, session.githubUserId)) return notFound(c);
  const owner = await ownerOf(c);
  if (owner instanceof Response) return owner;
  const page = await anyPageBySlug(c.env.DB, c.req.param('slug') ?? '');
  if (!page) return notFound(c);
  if (!(await sameText(`"${await markOf(page)}"`, c.req.header('If-Match') ?? ''))) {
    return c.json({ error: 'stale' }, 409, NO_STORE);
  }
  // Primero la página: si falla lo segundo, la lista sigue ofreciendo repetirlo.
  await pageStub(c.env, page).setRetired(blocked);
  await setBlocked(c.env.DB, page, blocked, session.githubUserId, Date.now());
  return c.body(null, 204, NO_STORE);
}
