import type { Context, Hono } from 'hono';
import {
  crewBeat,
  crewLink,
  inviteCode,
  localId,
  newCrewCode,
  newOfficePlan,
  randomId,
} from '@myzum/shared';
import type { Env } from '../app.ts';
import { isInvited, ownerOf, sessionOf } from '../auth/routes.ts';
import { randomToken, sha256Hex } from '../auth/tokens.ts';
import { NO_STORE, notFound } from '../base.ts';
import type { ErrorBody } from '../base.ts';
import {
  addCrewCode,
  addCrewKey,
  crewKeysOf,
  crewOf,
  dropCrewKey,
  dropPlan,
  keepPlan,
  plansOf,
  takeCrewCode,
} from '../db/crew.ts';
import { pageOfAccount } from '../db/index.ts';
import { pageStub } from '../page/page-stub.ts';
import { mayTell, slowDown } from '../security/limits.ts';

type Vars = { Bindings: Env; Variables: { host: string } };

export const CREW_PATH = '/api/equipo';
export const LINK_PATH = '/api/equipo/enlazar';
export const PLAN_PATH = '/api/equipo/oficina';

const forbidden = (c: Context) => c.json<ErrorBody>({ error: 'forbidden' }, 403, NO_STORE);

/** De qué edificio es la llave que trae, o la respuesta que hay que dar. */
async function teamOf(c: Context<Vars>, limit: 'LIMIT_WRITE' | 'LIMIT_RARE') {
  const [, token] = /^Bearer ([\w-]+)$/.exec(c.req.header('Authorization') ?? '') ?? [];
  const key = inviteCode.safeParse(token);
  // Con otra forma no puede ser una llave: no se consulta nada.
  if (!key.success) return forbidden(c);
  const hash = await sha256Hex(key.data);
  if (!(await mayTell(c.env, hash, limit))) return slowDown(c);
  const found = await crewOf(c.env.DB, hash);
  return found && isInvited(c.env, found.ownerId) ? found : forbidden(c);
}

/**
 * Un equipo de agentes de IA cuenta qué está haciendo (ADR 0045) y propone su oficina (ADR 0052), y su
 * dueño dice cuáles valen. La llave va en una cabecera, nunca en la dirección, y de ella solo se guarda
 * el SHA-256.
 */
export function addCrewRoutes(app: Hono<Vars>): void {
  app.post(CREW_PATH, async (c) => {
    const team = await teamOf(c, 'LIMIT_WRITE');
    if (team instanceof Response) return team;
    const beat = crewBeat.safeParse(await c.req.json().catch(() => null));
    if (!beat.success) return c.json({ error: 'invalid' }, 400, NO_STORE);
    // El aviso dice a qué ciudad va: una huella registrada en otra página no recibe nada.
    if (beat.data.page !== team.slug) return forbidden(c);
    const known = await pageStub(c.env, team.page).hearCrew(team.projectId, beat.data);
    // Se dice si ese puesto no tiene personaje: solo lo lee quien ya tiene la llave.
    return known ? c.body(null, 204, NO_STORE) : c.json({ error: 'no_post' }, 409, NO_STORE);
  });

  app.post(LINK_PATH, async (c) => {
    const input = crewLink.safeParse(await c.req.json().catch(() => null));
    if (!input.success) return forbidden(c);
    const now = Date.now();
    const found = await takeCrewCode(c.env.DB, await sha256Hex(input.data.code), now);
    if (!found || !isInvited(c.env, found.ownerId)) return forbidden(c);
    const { projectId, ai, slug } = found;
    const what = { projectId, ai, hash: input.data.hash };
    const key = await addCrewKey(c.env.DB, found.page, what, now);
    return key
      ? c.json({ page: slug, ai }, 201, NO_STORE)
      : c.json({ error: 'too_many' }, 409, NO_STORE);
  });

  app.post(PLAN_PATH, async (c) => {
    const team = await teamOf(c, 'LIMIT_RARE');
    if (team instanceof Response) return team;
    const input = newOfficePlan.safeParse(await c.req.json().catch(() => null));
    if (!input.success) {
      // Dónde está el fallo, para que la IA lo corrija. Nunca lo que traía.
      const where = [...new Set(input.error.issues.map((i) => i.path.map(String).join('.')))];
      return c.json({ error: 'invalid', where: where.slice(0, 20) }, 400, NO_STORE);
    }
    if (input.data.page !== team.slug) return forbidden(c);
    await keepPlan(c.env.DB, team.page, team.projectId, input.data.plan, Date.now());
    return c.body(null, 204, NO_STORE);
  });

  app.get('/api/my/crew', async (c) => {
    const session = await sessionOf(c);
    if (!session) return c.json<ErrorBody>({ error: 'signed_out' }, 401, NO_STORE);
    const page = await pageOfAccount(c.env.DB, session.accountId);
    const [keys, plans] = page
      ? await Promise.all([crewKeysOf(c.env.DB, page.id), plansOf(c.env.DB, page.id)])
      : [[], []];
    return c.json({ keys, plans }, 200, NO_STORE);
  });

  app.post('/api/my/crew/codes', async (c) => {
    const owner = await ownerOf(c);
    if (owner instanceof Response) return owner;
    const input = newCrewCode.safeParse(await c.req.json().catch(() => null));
    const page = await pageOfAccount(c.env.DB, owner.accountId);
    if (!input.success || !page) return c.json({ error: 'invalid' }, 400, NO_STORE);
    const code = randomToken();
    const what = { ...input.data, hash: await sha256Hex(code) };
    await addCrewCode(c.env.DB, page.id, what, Date.now());
    return c.json({ code }, 201, NO_STORE);
  });

  app.delete('/api/my/crew/plans/:project', async (c) => {
    const owner = await ownerOf(c);
    if (owner instanceof Response) return owner;
    const project = localId.safeParse(c.req.param('project'));
    const page = await pageOfAccount(c.env.DB, owner.accountId);
    if (!project.success || !page) return notFound(c);
    await dropPlan(c.env.DB, page.id, project.data);
    return c.body(null, 204, NO_STORE);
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
