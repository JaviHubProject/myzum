import type { Hono } from 'hono';
import { crewBeat, inviteCode, newCrewKey, randomId } from '@myzum/shared';
import type { Env } from '../app.ts';
import { isInvited, ownerOf, sessionOf } from '../auth/routes.ts';
import { sha256Hex } from '../auth/tokens.ts';
import { NO_STORE, notFound } from '../base.ts';
import type { ErrorBody } from '../base.ts';
import { addCrewKey, crewKeysOf, crewOf, dropCrewKey } from '../db/crew.ts';
import { pageOfAccount } from '../db/index.ts';
import { pageStub } from '../page/page-stub.ts';
import { mayTell, slowDown } from '../security/limits.ts';

type App = Hono<{ Bindings: Env; Variables: { host: string } }>;

export const CREW_PATH = '/api/equipo';

/**
 * Un equipo de agentes de IA cuenta qué está haciendo (ADR 0045), y su dueño dice qué llaves valen. La
 * llave va en una cabecera, nunca en la dirección, y de ella solo se guarda el SHA-256.
 */
export function addCrewRoutes(app: App): void {
  app.post(CREW_PATH, async (c) => {
    const [, token] = /^Bearer ([\w-]+)$/.exec(c.req.header('Authorization') ?? '') ?? [];
    const key = inviteCode.safeParse(token);
    // Con otra forma no puede ser una llave: no se consulta nada.
    if (!key.success) return c.json<ErrorBody>({ error: 'forbidden' }, 403, NO_STORE);
    const hash = await sha256Hex(key.data);
    if (!(await mayTell(c.env, hash))) return slowDown(c);
    const found = await crewOf(c.env.DB, hash);
    if (!found || !isInvited(c.env, found.ownerId)) {
      return c.json<ErrorBody>({ error: 'forbidden' }, 403, NO_STORE);
    }
    const beat = crewBeat.safeParse(await c.req.json().catch(() => null));
    if (!beat.success) return c.json({ error: 'invalid' }, 400, NO_STORE);
    // Quien haya copiado la huella en su página no recibe nada: el aviso dice a cuál va.
    if (beat.data.page !== found.slug) {
      return c.json<ErrorBody>({ error: 'forbidden' }, 403, NO_STORE);
    }
    const known = await pageStub(c.env, found.page).hearCrew(found.projectId, beat.data);
    // Se dice si ese puesto no tiene personaje: solo lo lee quien ya tiene la llave.
    return known ? c.body(null, 204, NO_STORE) : c.json({ error: 'no_post' }, 409, NO_STORE);
  });

  app.get('/api/my/crew', async (c) => {
    const session = await sessionOf(c);
    if (!session) return c.json<ErrorBody>({ error: 'signed_out' }, 401, NO_STORE);
    const page = await pageOfAccount(c.env.DB, session.accountId);
    const keys = page ? await crewKeysOf(c.env.DB, page.id) : [];
    return c.json({ keys }, 200, NO_STORE);
  });

  app.post('/api/my/crew', async (c) => {
    const owner = await ownerOf(c);
    if (owner instanceof Response) return owner;
    const input = newCrewKey.safeParse(await c.req.json().catch(() => null));
    const page = await pageOfAccount(c.env.DB, owner.accountId);
    if (!input.success || !page) return c.json({ error: 'invalid' }, 400, NO_STORE);
    const key = await addCrewKey(c.env.DB, page.id, input.data, Date.now());
    return key ? c.json({ key }, 201, NO_STORE) : c.json({ error: 'too_many' }, 409, NO_STORE);
  });

  app.delete('/api/my/crew/:id', async (c) => {
    const owner = await ownerOf(c);
    if (owner instanceof Response) return owner;
    const id = randomId.safeParse(c.req.param('id'));
    const page = await pageOfAccount(c.env.DB, owner.accountId);
    if (!id.success || !page) return notFound(c);
    const project = await dropCrewKey(c.env.DB, page.id, id.data);
    if (project === null) return notFound(c);
    await pageStub(c.env, page.id).forgetCrew(project);
    return c.body(null, 204, NO_STORE);
  });
}
