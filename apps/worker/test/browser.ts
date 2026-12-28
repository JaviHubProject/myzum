import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/app.ts';

export const BASE = 'https://myzum.test';
export const SECRET = 'CANARY-client-secret-7f3e';
export const GITHUB_TOKEN = 'ghu_CANARYtoken7f3e';
const APP = {
  GITHUB_CLIENT_ID: 'Iv1.demo',
  GITHUB_CLIENT_SECRET: SECRET,
  INVITED_GITHUB_IDS: ' 41, 42 ',
  // Todos los tests salen de la misma dirección: los límites se prueban aparte.
  LIMIT_READ: undefined,
  LIMIT_WRITE: undefined,
  LIMIT_RARE: undefined,
  LIMIT_GITHUB: undefined,
};
type Call = { url: string; init: RequestInit };

/** Lo que responde GitHub y lo que se le ha pedido. */
export const gh: {
  calls: Call[];
  profile: unknown;
  granted: unknown;
  /** Lo público, por ruta. */
  api: Record<string, unknown>;
} = {
  api: {},
  calls: [],
  profile: null,
  granted: null,
};
/** GitHub de mentira: responde lo que el test diga y apunta lo que le piden. */
const github = ((input: string, init: RequestInit = {}) => {
  gh.calls.push({ url: input, init });
  if (input.includes('access_token')) return Promise.resolve(Response.json(gh.granted));
  if (input.endsWith('/user')) {
    return gh.profile instanceof Error
      ? Promise.reject(gh.profile)
      : Promise.resolve(Response.json(gh.profile));
  }
  const { pathname } = new URL(input);
  if (/^\/(?:users|repositories|user\/installations)\b/.test(pathname)) {
    const found = gh.api[pathname];
    return Promise.resolve(
      found === undefined || typeof found === 'number'
        ? new Response(null, { status: found ?? 500 })
        : Response.json(found),
    );
  }
  return Promise.resolve(new Response(null, { status: 204 }));
}) as typeof fetch;

/** Un navegador: guarda las cookies y las devuelve. */
export class Browser {
  readonly jar = new Map<string, string>();
  readonly raw: string[] = [];
  readonly #vars: object;
  constructor(vars: object = {}) {
    this.#vars = vars;
  }
  async go(path: string, init: RequestInit = {}): Promise<Response> {
    const ctx = createExecutionContext();
    const headers = new Headers(init.headers);
    // Como un navegador: al volver de GitHub, lo `Strict` se queda en casa.
    const back = path.startsWith('/auth/callback');
    const sent = [...this.jar].filter(([name]) => !back || name !== '__Host-myzum-session');
    if (sent.length) headers.set('Cookie', sent.map((c) => c.join('=')).join('; '));
    const res = await createApp(github).fetch(
      new Request(`${BASE}${path}`, { redirect: 'manual', ...init, headers }),
      { ...env, ALLOWED_HOSTS: 'myzum.test', ...APP, ...this.#vars } as unknown as Env,
      ctx,
    );
    await waitOnExecutionContext(ctx);
    for (const line of res.headers.getSetCookie()) {
      this.raw.push(line);
      const [, name = '', value = ''] = /^([^=]+)=([^;]*)/.exec(line) ?? [];
      if (value && !/Max-Age=0/.test(line)) this.jar.set(name, value);
      else this.jar.delete(name);
    }
    return res;
  }
  me = async () =>
    (await (await this.go('/api/me')).json()) as {
      canSignIn: boolean;
      user: { login: string; csrf: string; slug: string | null } | null;
    };
  /** Ida a GitHub: devuelve lo que GitHub recibiría. */
  async leave(query = ''): Promise<URL> {
    return new URL((await this.go(`/auth/login${query}`)).headers.get('Location')!);
  }
  async signIn(query = ''): Promise<Response> {
    const state = (await this.leave(query)).searchParams.get('state')!;
    return this.go(`/auth/callback?code=abc&state=${state}`);
  }
}

/** Cabeceras que solo puede mandar nuestra web. */
export const ours = async (b: Browser): Promise<Record<string, string>> => ({
  Origin: BASE,
  'X-Myzum-CSRF': (await b.me()).user?.csrf ?? '',
});

/** Una persona invitada, ya dentro. */
export async function person(id: number, login: string): Promise<Browser> {
  gh.granted = { access_token: GITHUB_TOKEN };
  gh.profile = { id, login, type: 'User' };
  const b = new Browser();
  await b.signIn();
  return b;
}
