import { githubLogin } from '@myzum/shared';
import { PublicRepos } from '../github/public.ts';
import { randomToken, sha256Base64url } from './tokens.ts';

const AUTHORIZE = 'https://github.com/login/oauth/authorize';
const TOKEN = 'https://github.com/login/oauth/access_token';
const API = 'https://api.github.com';
/** GitHub no puede dejar una petición colgada. */
const TIMEOUT_MS = 8000;
/** Y leer sus repos solo es una ayuda: todo junto, no retrasa la entrada más que esto. */
const REPOS_MS = 4000;

export interface GithubApp {
  clientId: string;
  clientSecret: string;
}
/** Lo único que Myzum sabe de alguien: su id numérico y su nombre de usuario. */
export interface GithubUser {
  id: number;
  login: string;
}

/** Lo que tiene que sobrevivir al viaje de ida y vuelta a GitHub. */
export interface Trip {
  state: string;
  verifier: string;
}
export const newTrip = (): Trip => ({ state: randomToken(), verifier: randomToken() });
/** Lo que creamos nosotros mide siempre esto: con otra forma no se molesta a GitHub. */
export const isTrip = (t: Trip): boolean =>
  [t.state, t.verifier].every((part) => /^[\w-]{43}$/.test(part));
export const isCode = (code: string | undefined): code is string =>
  code !== undefined && /^[\w-]{1,128}$/.test(code);

/** Dirección de GitHub a la que se manda a quien quiere entrar: con `state` y PKCE (T18). */
export async function authorizeUrl(
  app: GithubApp,
  trip: Trip,
  redirectUri: string,
): Promise<string> {
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    client_id: app.clientId,
    redirect_uri: redirectUri,
    state: trip.state,
    code_challenge: await sha256Base64url(trip.verifier),
    code_challenge_method: 'S256',
  }).toString();
  return url.href;
}

/** Un campo de un JSON ajeno, sin fiarse de su forma. */
const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;

export interface Known {
  user: GithubUser;
  /** Sus repos públicos y los conectados, con su propio cupo. `null` lo que GitHub no conteste. */
  repos: () => Promise<{
    open: Awaited<ReturnType<PublicRepos['list']>>;
    connected: Awaited<ReturnType<PublicRepos['connected']>>;
  }>;
  revoke: () => Promise<void>;
}

/**
 * Cambia el código por la identidad de quien entra. El token de GitHub se usa para leer `/user` y, si
 * se pide, sus repos (ADR 0040, 0042), y se revoca: ni se guarda ni sale de aquí (T17). `null` si algo no cuadra;
 * nunca se dice qué, ni se escribe en el registro.
 */
export async function identify(
  app: GithubApp,
  code: string,
  verifier: string,
  redirectUri: string,
  send: typeof fetch,
): Promise<Known | null> {
  const call = async (url: string, init: RequestInit): Promise<unknown> => {
    const res = await send(url, {
      ...init,
      // Una redirección podría llevarse el secreto a otro sitio.
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Accept: 'application/json', 'User-Agent': 'myzum', ...init.headers },
    });
    return res.ok ? res.json() : null;
  };

  let revoke = (): Promise<void> => Promise.resolve();
  try {
    const granted = await call(TOKEN, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: app.clientId,
        client_secret: app.clientSecret,
        code,
        code_verifier: verifier,
        redirect_uri: redirectUri,
      }),
    });
    const token = field(granted, 'access_token');
    if (typeof token !== 'string' || !/^[\w.~+/=-]{1,2048}$/.test(token)) return null;

    revoke = async () => {
      const basic = btoa(`${app.clientId}:${app.clientSecret}`);
      await call(`${API}/applications/${encodeURIComponent(app.clientId)}/token`, {
        method: 'DELETE',
        headers: { Authorization: `Basic ${basic}` },
        body: JSON.stringify({ access_token: token }),
      }).catch(() => undefined);
    };

    const profile = await call(`${API}/user`, { headers: { Authorization: `Bearer ${token}` } });
    const id = field(profile, 'id');
    const login = githubLogin.safeParse(field(profile, 'login'));
    // Una organización o un bot no son una persona.
    const person = field(profile, 'type') === 'User';
    if (
      typeof id !== 'number' ||
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      !login.success ||
      !person
    ) {
      await revoke();
      return null;
    }
    const repos = async () => {
      const mine = new PublicRepos({ token }, send, AbortSignal.timeout(REPOS_MS));
      const [open, connected] = await Promise.all([
        mine.list({ githubUserId: id, login: login.data }),
        mine.connected(id),
      ]);
      return { open, connected };
    };
    return { user: { id, login: login.data }, repos, revoke };
  } catch {
    // Sin red o con una respuesta rota: si ya había token, tampoco se queda vivo.
    await revoke();
    return null;
  }
}
