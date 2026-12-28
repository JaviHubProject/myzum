import type { Context, Hono } from 'hono';
import { deleteCookie } from 'hono/cookie';
import { newInvite, randomId } from '@myzum/shared';
import { NO_STORE, notFound } from '../base.ts';
import type { Env } from '../app.ts';
import type { ErrorBody } from '../base.ts';
import { githubApp, ownerOf, SESSION_CLEAR, sessionOf } from '../auth/routes.ts';
import { SESSION_COOKIE } from '../auth/session.ts';
import type { Session } from '../auth/session.ts';
import { randomToken, sha256Hex } from '../auth/tokens.ts';
import { tidyCrewKeys } from '../db/crew.ts';
import { describePage } from '../db/neighbours.ts';
import { keptPublicRepos, reposOf } from '../db/repos.ts';
import {
  createPage,
  deleteAccount,
  PageExistsError,
  pageOfAccount,
  renamePage,
  SlugUnavailableError,
} from '../db/index.ts';
import { cardOf, PublicRepos, SILENT } from '../github/public.ts';
import { byteLength, MAX_CONFIG_BYTES, parseConfigInput } from '../page/config-input.ts';
import type { ConfigIssue } from '../page/config-input.ts';
import { pageStub } from '../page/page-stub.ts';
import { mayAsk, slowDown } from '../security/limits.ts';

/** Recién leída al entrar, no hace falta volver a preguntar. */
const FRESH_MS = 10 * 60 * 1000;

type App = Hono<{ Bindings: Env; Variables: { host: string } }>;
type Ctx = Context<{ Bindings: Env; Variables: { host: string } }>;

/** Por qué no se ha guardado. Nunca lleva valores: solo dónde está el fallo (ADR 0030). */
export interface SaveError {
  error: 'invalid' | 'slug_unavailable' | 'stale' | 'too_many';
  issues?: ConfigIssue[];
}

/** `If-Match: "3"`: la versión sobre la que se ha editado. 0 si aún no había página. */
function revisionOf(c: Ctx): number | null {
  const m = /^"(\d{1,9})"$/.exec(c.req.header('If-Match') ?? '');
  return m ? Number(m[1]) : null;
}

const refuse = (c: Ctx, body: SaveError, status: 400 | 409) =>
  c.json<SaveError>(body, status, NO_STORE);

/**
 * La página de quien está dentro (ADR 0030). Ninguna ruta admite un id de página ni de cuenta:
 * los dos salen de la sesión (ADR 0001, T1).
 */
export function addOwnerRoutes(app: App, send: typeof fetch): void {
  app.get('/api/my/page', async (c) => {
    const session = await sessionOf(c);
    if (!session) return c.json<ErrorBody>({ error: 'signed_out' }, 401, NO_STORE);
    const page = await pageOfAccount(c.env.DB, session.accountId);
    const saved = page && (await pageStub(c.env, page.id).getForOwner());
    // La dirección buena es la del índice, que es por la que se entra.
    const config = page &&
      saved?.config && {
        ...saved.config,
        page: { ...saved.config.page, slug: page.slug },
      };
    const pages = saved?.cvPages ?? 0;
    return c.json(
      {
        revision: saved?.revision ?? 0,
        config: config ?? null,
        // Antes de guardar por primera vez no hay página donde dejar un CV.
        ...(saved?.config && { cvFile: pages ? { pages } : null }),
      },
      200,
      NO_STORE,
    );
  });

  app.put('/api/my/page', async (c) => {
    const owner = await ownerOf(c);
    if (owner instanceof Response) return owner;
    const revision = revisionOf(c);
    const input = parseConfigInput(await c.req.text());
    if (revision === null || !input.ok) {
      const issues = input.ok ? undefined : input.issues;
      return refuse(c, { error: 'invalid', ...(issues && { issues }) }, 400);
    }
    return save(c, owner, revision, input.config);
  });

  /** Los códigos de invitado de su página (ADR 0035). El código solo sale una vez, al crearlo. */
  app.get('/api/my/invites', async (c) => {
    const session = await sessionOf(c);
    if (!session) return c.json<ErrorBody>({ error: 'signed_out' }, 401, NO_STORE);
    const page = await pageOfAccount(c.env.DB, session.accountId);
    const invites = page ? await pageStub(c.env, page.id).listInvites() : [];
    return c.json({ invites }, 200, NO_STORE);
  });

  app.post('/api/my/invites', async (c) => {
    const owner = await ownerOf(c);
    if (owner instanceof Response) return owner;
    const input = newInvite.safeParse(await c.req.json().catch(() => null));
    const page = await pageOfAccount(c.env.DB, owner.accountId);
    if (!input.success || !page) return refuse(c, { error: 'invalid' }, 400);
    const code = randomToken();
    const stub = pageStub(c.env, page.id);
    const invite = await stub.createInvite(input.data, await sha256Hex(code));
    if (!invite) return refuse(c, { error: 'too_many' }, 409);
    return c.json({ invite, code }, 201, NO_STORE);
  });

  // El id solo vale dentro de la página de la sesión: el de otra persona no existe aquí (T2).
  app.delete('/api/my/invites/:id', async (c) => {
    const owner = await ownerOf(c);
    if (owner instanceof Response) return owner;
    const id = randomId.safeParse(c.req.param('id'));
    const page = await pageOfAccount(c.env.DB, owner.accountId);
    if (!id.success || !page) return notFound(c);
    if (!(await pageStub(c.env, page.id).removeInvite(id.data))) return notFound(c);
    return c.body(null, 204, NO_STORE);
  });

  /** Los repos que puede conectar. Llegan cuando instala la GitHub App (ADR 0034). */
  app.get('/api/my/repos', async (c) => {
    const session = await sessionOf(c);
    if (!session) return c.json<ErrorBody>({ error: 'signed_out' }, 401, NO_STORE);
    const app = /^[a-z0-9-]{1,60}$/.exec(c.env.GITHUB_APP_SLUG ?? '')?.[0];
    const install = app ? `https://github.com/apps/${app}/installations/new` : null;
    const repos = await reposOf(c.env.DB, session.accountId);
    // Con `target`, GitHub abre ya la cuenta de quien instala.
    return c.json({ repos, install, target: session.githubUserId }, 200, NO_STORE);
  });

  /** Sus repos públicos, para elegir cuáles construir, y lo que hace falta de cada uno (ADR 0039). */
  app.get('/api/my/projects', async (c) => {
    const session = await sessionOf(c);
    if (!session) return c.json<ErrorBody>({ error: 'signed_out' }, 401, NO_STORE);
    if (!(await mayAsk(c.env, session.accountId))) return slowDown(c);
    const github = githubApp(c.env);
    const now = Date.now();
    const kept = await keptPublicRepos(c.env.DB, session.accountId, now);
    const fresh = kept && now - kept.readAt < FRESH_MS;
    const live = github && !fresh ? await new PublicRepos(github, send).list(session) : null;
    const found = live ?? kept?.repos;
    return found
      ? c.json({ projects: found.map(cardOf) }, 200, NO_STORE)
      : c.json({ error: 'github' }, 502, NO_STORE);
  });
  app.get('/api/my/projects/:id', async (c) => {
    const session = await sessionOf(c);
    if (!session) return c.json<ErrorBody>({ error: 'signed_out' }, 401, NO_STORE);
    const [github, id] = [githubApp(c.env), Number(c.req.param('id'))];
    if (!github || !Number.isSafeInteger(id) || id < 1) return notFound(c);
    if (!(await mayAsk(c.env, session.accountId))) return slowDown(c);
    const live = await new PublicRepos(github, send).details(id, session.githubUserId);
    // Solo si GitHub calla. Si dice que ya no es público, la copia no cuenta.
    const kept =
      live === SILENT && (await keptPublicRepos(c.env.DB, session.accountId, Date.now()));
    const found = live === SILENT ? kept && kept.repos.find((r) => r.id === id) : live;
    if (found) return c.json(found, 200, NO_STORE);
    // Callar no es decir que no: con un 404 el editor quita el edificio.
    return live === SILENT ? c.json({ error: 'github' }, 502, NO_STORE) : notFound(c);
  });

  // Se borra todo y de verdad: la página, la cuenta y todas sus sesiones.
  app.delete('/api/my/account', async (c) => {
    const owner = await ownerOf(c);
    if (owner instanceof Response) return owner;
    const page = await pageOfAccount(c.env.DB, owner.accountId);
    // Primero el contenido: si algo falla después, se puede repetir. Y si la página ha nacido
    // mientras tanto, el índice dice cuál es.
    if (page) await pageStub(c.env, page.id).erase();
    const late = await deleteAccount(c.env.DB, owner.accountId, Date.now());
    if (late && late !== page?.id) await pageStub(c.env, late).erase();
    deleteCookie(c, SESSION_COOKIE, SESSION_CLEAR);
    return c.body(null, 204, NO_STORE);
  });
}

type Config = Extract<ReturnType<typeof parseConfigInput>, { ok: true }>['config'];

async function save(c: Ctx, owner: Session, revision: number, config: Config): Promise<Response> {
  const res = await store(c, owner, revision, config);
  if (res.ok) {
    const { revision: saved } = await res.clone().json<{ revision: number }>();
    const copy = () =>
      describePage(c.env.DB, owner.accountId, saved, {
        listed: config.visitors.listed === true,
        name: config.page.displayName,
        title: config.page.title.es,
      });
    // Quien se quita de Explorar tiene que dejar de salir: un fallo suelto de la base no lo impide.
    await copy().catch(copy).catch(copy);
    const page = await pageOfAccount(c.env.DB, owner.accountId);
    const projects = config.projects.map((p) => p.id);
    if (page) await tidyCrewKeys(c.env.DB, page.id, projects).catch(() => undefined);
  }
  return res;
}

async function store(c: Ctx, owner: Session, revision: number, config: Config): Promise<Response> {
  const { DB } = c.env;
  const { slug } = config.page;
  // El nombre de GitHub lo pone la sesión, diga lo que diga el archivo.
  const json = JSON.stringify({ ...config, page: { ...config.page, ownerLogin: owner.login } });
  // Los valores por defecto ocupan: se mide lo que se va a guardar, antes de tocar nada.
  if (byteLength(json) > MAX_CONFIG_BYTES) return refuse(c, { error: 'invalid' }, 400);
  const page = await pageOfAccount(DB, owner.accountId);
  try {
    if (!page) {
      if (revision !== 0) return refuse(c, { error: 'stale' }, 409);
      const id = await createPage(DB, owner.accountId, slug, Date.now());
      return done(c, await pageStub(c.env, id).putConfig(json, 0));
    }
    const stub = pageStub(c.env, page.id);
    if (page.slug === slug) return done(c, await stub.putConfig(json, revision));

    // Cambia de dirección: antes se mira que nadie haya guardado entre medias.
    const current = await stub.getForOwner();
    if ((current?.revision ?? 0) !== revision) return refuse(c, { error: 'stale' }, 409);
    if (current?.full) return slowDown(c);
    if (!(await renamePage(DB, owner.accountId, page.slug, slug, Date.now()))) {
      return refuse(c, { error: 'stale' }, 409);
    }
    const result = await stub.putConfig(json, revision);
    if (!result.ok) {
      // Vuelta atrás, solo si la dirección sigue siendo la que ha puesto esta petición y nadie ha
      // guardado ya con ella (un doble clic).
      const kept = (await stub.getForOwner()).config?.page.slug === slug;
      if (!kept) {
        await renamePage(DB, owner.accountId, slug, page.slug, Date.now()).catch(() => false);
      }
    }
    return done(c, result);
  } catch (err) {
    if (err instanceof PageExistsError) return refuse(c, { error: 'stale' }, 409);
    if (err instanceof SlugUnavailableError) return refuse(c, { error: 'slug_unavailable' }, 409);
    throw err;
  }
}

type Saved = { ok: true; revision: number } | { ok: false; error: string; issues?: ConfigIssue[] };
function done(c: Ctx, result: Saved): Response {
  if (result.ok) return c.json({ revision: result.revision }, 200, NO_STORE);
  if (result.error === 'full') return slowDown(c);
  if (result.error === 'stale' || result.error === 'erased')
    return refuse(c, { error: 'stale' }, 409);
  return refuse(c, { error: 'invalid', ...(result.issues && { issues: result.issues }) }, 400);
}
