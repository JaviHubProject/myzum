import type { Context, Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { CookieOptions } from 'hono/utils/cookie';
import { NO_STORE, notFound } from '../base.ts';
import type { Env } from '../app.ts';
import type { ErrorBody } from '../base.ts';
import { keepPublicRepos, saveConnected } from '../db/repos.ts';
import { accountForGithub, addressOf, mayOpen, pageOfAccount } from '../db/index.ts';
import { pageStub } from '../page/page-stub.ts';
import { isAdmin } from '../neighbours/routes.ts';
import { authorizeUrl, identify, isCode, isTrip, newTrip } from './github.ts';
import type { GithubApp, Known } from './github.ts';
import {
  closeSession,
  isOurs,
  openSession,
  readSession,
  SESSION_COOKIE,
  SESSION_MS,
  sessionMark,
  TRIP_COOKIE,
} from './session.ts';
import type { Session } from './session.ts';
import { sameText } from './tokens.ts';

type App = Hono<{ Bindings: Env; Variables: { host: string } }>;
type Ctx = Context<{ Bindings: Env; Variables: { host: string } }>;

/** Cómo ha acabado un intento de entrar. Lista cerrada: es lo único que va en la dirección. */
export type Outcome = 'invitacion' | 'completo' | 'error';
/** Diez minutos para volver de GitHub. */
const TRIP_SECONDS = 600;
/** A dónde se puede volver después de entrar, además de a la portada. */
const BACK_TO: ReadonlyMap<string, string> = new Map([
  ['editar', '/editar'],
  ['conectado', '/editar?conectado=1'],
]);
export const CSRF_HEADER = 'X-Myzum-CSRF';

/** `__Host-` exige Secure, Path=/ y ningún Domain. En local, el navegador trata localhost igual. */
const COOKIE = { httpOnly: true, secure: true, path: '/' } as const satisfies CookieOptions;
/** Con lo que se borra la cookie de sesión. */
export const SESSION_CLEAR = COOKIE;
/** Strict: nuestra web pide los datos desde nuestra web, así que no hace falta más. */
const SESSION_OPTIONS = { ...COOKIE, sameSite: 'Strict', maxAge: SESSION_MS / 1000 } as const;
/** Lax: a esta la trae de vuelta un enlace de GitHub. */
const TRIP_OPTIONS = { ...COOKIE, sameSite: 'Lax', maxAge: TRIP_SECONDS } as const;

/** Sin los dos datos de la GitHub App, entrar no existe en esta instancia. */
export function githubApp(env: Env): GithubApp | null {
  const { GITHUB_CLIENT_ID: clientId, GITHUB_CLIENT_SECRET: clientSecret } = env;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** Cuentas que admite una instancia abierta si su operador no dice otra cosa: el plan es gratuito. */
const DEFAULT_MAX_ACCOUNTS = 200;

/**
 * Quién puede entrar: las personas invitadas, por id numérico de GitHub (el nombre de usuario puede
 * cambiar de manos), o cualquiera si quien opera la instancia lo ha abierto a propósito (ADR 0037).
 */
export function isInvited(env: Env, githubUserId: number): boolean {
  return env.OPEN_SIGNUP === 'si' || isNamed(env, githubUserId);
}
const isNamed = (env: Env, githubUserId: number): boolean =>
  (env.INVITED_GITHUB_IDS ?? '').split(',').some((id) => id.trim() === String(githubUserId));

/** El host ya pasó la lista blanca (ADR 0014): nadie puede meter aquí otro sitio. */
export const originOf = (c: Ctx) => `${new URL(c.req.url).protocol}//${c.get('host')}`;

/**
 * Sesión de quien hace la petición, o null. Retirar la invitación cierra la puerta en la
 * siguiente petición, sin esperar a que caduque la sesión.
 */
export async function sessionOf(c: Ctx): Promise<Session | null> {
  const token = getCookie(c, SESSION_COOKIE);
  const session = await readSession(c.env.DB, token, Date.now());
  if (!session || !token || isInvited(c.env, session.githubUserId)) return session;
  // Se borra de verdad: si se le vuelve a invitar, no revive.
  await closeSession(c.env.DB, token);
  return null;
}

/**
 * Sesión para una ruta que cambia algo: además de estar dentro, la petición tiene que salir de
 * nuestra web. Si no, la respuesta que hay que devolver.
 */
export async function ownerOf(c: Ctx): Promise<Session | Response> {
  const session = await sessionOf(c);
  if (!session) return c.json<ErrorBody>({ error: 'signed_out' }, 401, NO_STORE);
  const ours = await isOurs(
    session,
    c.req.header('Origin'),
    originOf(c),
    c.req.header(CSRF_HEADER),
  );
  return ours ? session : c.json<ErrorBody>({ error: 'forbidden' }, 403, NO_STORE);
}

/** Entrar con GitHub, salir y saber quién eres (ADR 0028). */
export function addAuthRoutes(app: App, send: typeof fetch): void {
  app.get('/auth/login', async (c) => {
    const github = githubApp(c.env);
    if (!github) return notFound(c);
    const trip = newTrip();
    const before = await sessionMark(getCookie(c, SESSION_COOKIE));
    // Quien ya estaba en el editor vuelve a él. De una lista cerrada: la dirección no la elige nadie.
    const from = BACK_TO.has(c.req.query('volver') ?? '') ? c.req.query('volver') : '';
    const kept = [trip.state, trip.verifier, before, from].join('.');
    setCookie(c, TRIP_COOKIE, kept, TRIP_OPTIONS);
    c.header('Cache-Control', 'no-store');
    return c.redirect(await authorizeUrl(github, trip, `${originOf(c)}/auth/callback`), 302);
  });

  app.get('/auth/callback', async (c) => {
    const github = githubApp(c.env);
    if (!github) return notFound(c);
    // A una dirección fija: ningún parámetro decide a dónde se vuelve.
    const back = (outcome?: Outcome) => {
      c.header('Cache-Control', 'no-store');
      return c.redirect(outcome ? `/?entrar=${outcome}` : (BACK_TO.get(from) ?? '/'), 302);
    };
    const trip = (getCookie(c, TRIP_COOKIE) ?? '').split('.');
    const [state = '', verifier = '', before = '', from = ''] = trip;
    // De un solo uso, salga bien o mal.
    deleteCookie(c, TRIP_COOKIE, COOKIE);
    const { code, state: returned } = c.req.query();
    const known = isTrip({ state, verifier }) && isCode(code) && returned !== undefined;
    if (!known || !(await sameText(state, returned))) {
      return back('error');
    }
    const found = await identify(github, code, verifier, `${originOf(c)}/auth/callback`, send);
    if (!found) return back('error');
    const entered = welcome(c, found, before, back, from !== 'conectado');
    // Desde ya: aunque quien entra cierre la pestaña a mitad, el token se revoca.
    c.executionCtx.waitUntil(entered.then(found.revoke, found.revoke));
    return entered;
  });

  async function welcome(
    c: Ctx,
    found: Known,
    before: string,
    back: (outcome?: Outcome) => Response,
    settled: boolean,
  ): Promise<Response> {
    // Quien no está invitado no deja rastro: ni cuenta ni sesión.
    if (!isInvited(c.env, found.user.id)) return back('invitacion');

    // El tope es para quien llega sin invitación: no puede dejar fuera a quien sí la tiene.
    const most = isNamed(c.env, found.user.id)
      ? Infinity
      : Number(c.env.MAX_ACCOUNTS ?? DEFAULT_MAX_ACCOUNTS);
    const now = Date.now();
    const may = await mayOpen(c.env.DB, found.user.id, most, now);
    if (may !== 'yes') return back(may === 'full' ? 'completo' : 'invitacion');

    const account = await accountForGithub(c.env.DB, found.user, now);
    // Con su propio cupo: el de la App y el de esta dirección los gastan todos (ADR 0040). Es una ayuda:
    // si falla, se entra igual.
    const { open, connected } = await found.repos();
    try {
      if (open) await keepPublicRepos(c.env.DB, account, open, now);
      // Recién dado el permiso, GitHub puede tardar en contarlo: lo que falte en la lista no se borra.
      const list = connected && { ...connected, whole: connected.whole && settled };
      const gone = list ? await saveConnected(c.env.DB, found.user.id, list) : [];
      const page = gone.length ? await pageOfAccount(c.env.DB, account) : null;
      if (page) await pageStub(c.env, page.id).forgetRepos(gone);
    } catch {
      console.error('repos_not_kept', {});
    }
    const token = await openSession(c.env.DB, account, before, now);
    setCookie(c, SESSION_COOKIE, token, SESSION_OPTIONS);
    return back();
  }

  app.post('/auth/logout', async (c) => {
    const owner = await ownerOf(c);
    if (owner instanceof Response) return owner;
    await closeSession(c.env.DB, getCookie(c, SESSION_COOKIE) ?? '');
    deleteCookie(c, SESSION_COOKIE, COOKIE);
    return c.body(null, 204, NO_STORE);
  });

  // 200 también sin sesión: no estar dentro es lo normal, no un error.
  app.get('/api/me', async (c) => {
    const session = await sessionOf(c);
    const page = session && (await addressOf(c.env.DB, session.accountId));
    const user = session && {
      login: session.login,
      csrf: session.csrf,
      slug: page?.slug ?? null,
      ...(page?.blocked && { blocked: true }),
      ...(isAdmin(c.env, session.githubUserId) && { admin: true }),
    };
    return c.json({ canSignIn: githubApp(c.env) !== null, user }, 200, NO_STORE);
  });
}
