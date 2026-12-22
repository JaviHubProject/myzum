import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/app.ts';
import { SESSION_MS } from '../src/auth/session.ts';
import { sha256Base64url, sha256Hex } from '../src/auth/tokens.ts';
import { MAX_SESSIONS } from '../src/db/sessions.ts';

const BASE = 'https://myzum.test';
const SECRET = 'CANARY-client-secret-7f3e';
const GITHUB_TOKEN = 'ghu_CANARYtoken7f3e';
const APP: Partial<Env> = {
  GITHUB_CLIENT_ID: 'Iv1.demo',
  GITHUB_CLIENT_SECRET: SECRET,
  INVITED_GITHUB_IDS: ' 41, 42 ',
};
type Call = { url: string; init: RequestInit };

let calls: Call[] = [];
let profile: unknown;
let granted: unknown;
/** GitHub de mentira: responde lo que el test diga y apunta lo que le piden. */
const github = ((input: string, init: RequestInit = {}) => {
  calls.push({ url: input, init });
  if (input.includes('access_token')) return Promise.resolve(Response.json(granted));
  if (input.endsWith('/user')) {
    return profile instanceof Error
      ? Promise.reject(profile)
      : Promise.resolve(Response.json(profile));
  }
  return Promise.resolve(new Response(null, { status: 204 }));
}) as typeof fetch;

/** Un navegador: guarda las cookies y las devuelve. */
class Browser {
  readonly jar = new Map<string, string>();
  readonly raw: string[] = [];
  readonly #vars: Partial<Env>;
  constructor(vars: Partial<Env> = {}) {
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
      { ...env, ALLOWED_HOSTS: 'myzum.test', ...APP, ...this.#vars },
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
  async leave(): Promise<URL> {
    return new URL((await this.go('/auth/login')).headers.get('Location')!);
  }
  async signIn(): Promise<Response> {
    const state = (await this.leave()).searchParams.get('state')!;
    return this.go(`/auth/callback?code=abc&state=${state}`);
  }
}
const sessions = async () =>
  (await env.DB.prepare('SELECT count(*) AS n FROM sessions').first<number>('n')) ?? 0;

beforeEach(() => {
  calls = [];
  granted = { access_token: GITHUB_TOKEN, token_type: 'bearer', refresh_token: 'ghr_CANARY' };
  profile = { id: 42, login: 'ada-demo', type: 'User', email: 'CANARY@example.com' };
});

describe('entrar con GitHub', () => {
  it('va a GitHub con state y PKCE, y nada más que eso queda en el navegador', async () => {
    const b = new Browser();
    const to = await b.leave();
    expect(to.origin + to.pathname).toBe('https://github.com/login/oauth/authorize');
    const q = Object.fromEntries(to.searchParams);
    expect(q).toMatchObject({
      client_id: 'Iv1.demo',
      redirect_uri: `${BASE}/auth/callback`,
      code_challenge_method: 'S256',
    });
    const [state, verifier] = b.jar.get('__Host-myzum-trip')!.split('.');
    expect(q['state']).toBe(state);
    expect(q['code_challenge']).toBe(await sha256Base64url(verifier!));
    expect(to.href).not.toContain(verifier);
    expect(to.href).not.toContain(SECRET);
    expect(b.raw[0]).toMatch(/; Max-Age=600; Path=\/; HttpOnly; Secure; SameSite=Lax$/);
    // Cada intento es distinto.
    expect((await new Browser().leave()).searchParams.get('state')).not.toBe(state);
  });

  it('crea la cuenta, abre sesión y vuelve a la portada', async () => {
    const b = new Browser();
    const res = await b.signIn();
    expect([res.status, res.headers.get('Location')]).toEqual([302, '/']);
    expect(await b.me()).toMatchObject({ user: { login: 'ada-demo', slug: null } });
    expect(b.jar.has('__Host-myzum-trip')).toBe(false);
    const cookie = b.raw.find((c) => c.startsWith('__Host-myzum-session='));
    expect(cookie).toMatch(/; Max-Age=604800; Path=\/; HttpOnly; Secure; SameSite=Strict$/);
    // El código solo se cambia una vez, con el verificador y sin seguir redirecciones.
    const body = calls[0]!.init.body as URLSearchParams;
    expect(body.get('code_verifier')).toMatch(/^[\w-]{43}$/);
    expect(calls.every((c) => c.init.redirect === 'manual' && c.init.signal)).toBe(true);
  });

  it('el token de GitHub se revoca y no se guarda, ni él ni el correo', async () => {
    const b = new Browser();
    await b.signIn();
    const revoke = calls.find((c) => c.init.method === 'DELETE')!;
    expect(revoke.url).toBe('https://api.github.com/applications/Iv1.demo/token');
    expect(revoke.init.body).toBe(JSON.stringify({ access_token: GITHUB_TOKEN }));
    const dump = JSON.stringify([
      (await env.DB.prepare('SELECT * FROM accounts').all()).results,
      (await env.DB.prepare('SELECT * FROM sessions').all()).results,
      b.raw,
    ]);
    expect(dump).not.toContain('CANARY');
    // Ni el token de sesión: solo su hash.
    const token = b.jar.get('__Host-myzum-session')!;
    expect(dump.replaceAll(b.raw.join(), '')).toContain(await sha256Hex(token));
    const { results } = await env.DB.prepare('SELECT token_hash FROM sessions').all();
    expect(JSON.stringify(results)).not.toContain(token);
  });

  it('volver a entrar usa la misma cuenta y pone al día el nombre', async () => {
    const count = () => env.DB.prepare('SELECT count(*) AS n FROM accounts').first<number>('n');
    await new Browser().signIn();
    const before = await count();
    profile = { id: 42, login: 'ada-nueva', type: 'User' };
    const b = new Browser();
    await b.signIn();
    expect(await count()).toBe(before);
    expect((await b.me()).user?.login).toBe('ada-nueva');
  });

  it('sin invitación no entra y no deja rastro', async () => {
    profile = { id: 4242, login: 'mallory', type: 'User' };
    const before = await sessions();
    const b = new Browser();
    expect((await b.signIn()).headers.get('Location')).toBe('/?entrar=invitacion');
    expect(b.jar.size).toBe(0);
    expect(await sessions()).toBe(before);
    const row = await env.DB.prepare('SELECT 1 FROM accounts WHERE github_user_id = 4242').first();
    expect(row).toBeNull();
    // Su token también se revoca.
    expect(calls.some((c) => c.init.method === 'DELETE')).toBe(true);
  });

  it('sin lista de invitados no entra nadie', async () => {
    for (const INVITED_GITHUB_IDS of ['', ',', '*', '4', '142']) {
      const b = new Browser({ INVITED_GITHUB_IDS });
      expect((await b.signIn()).headers.get('Location')).toBe('/?entrar=invitacion');
    }
  });

  it('retirar la invitación cierra la sesión que ya estaba abierta', async () => {
    const b = new Browser();
    await b.signIn();
    const out = new Browser({ INVITED_GITHUB_IDS: '41' });
    for (const [k, v] of b.jar) out.jar.set(k, v);
    expect((await out.me()).user).toBeNull();
    // Borrada, no en pausa: volver a invitarla no la revive.
    expect((await b.me()).user).toBeNull();
  });
});

describe('ataques al volver de GitHub (T18)', () => {
  const fails = async (b: Browser, path: string) => {
    const res = await b.go(path);
    expect(res.headers.get('Location'), path).toBe('/?entrar=error');
    expect(b.jar.has('__Host-myzum-session'), path).toBe(false);
  };

  it('un state ajeno, vacío o ausente no abre sesión ni gasta el código', async () => {
    const victim = new Browser();
    const attacker = (await new Browser().leave()).searchParams.get('state');
    for (const query of [
      `code=abc&state=${attacker}`,
      'code=abc&state=',
      'code=abc',
      'state=x',
      '',
    ]) {
      await victim.leave();
      await fails(victim, `/auth/callback?${query}`);
      // El intento fallido también quema el viaje.
      expect(victim.jar.has('__Host-myzum-trip')).toBe(false);
    }
    // Inventarse el viaje entero no hace que llamemos a GitHub con nuestro secreto.
    for (const [trip, query] of [
      ['a.b.', 'code=x&state=a'],
      [`${'a'.repeat(43)}.${'b'.repeat(43)}.`, `code=${'x'.repeat(500)}&state=${'a'.repeat(43)}`],
      [`${'a'.repeat(43)}.${'b'.repeat(43)}.`, `code=a%0d%0ab&state=${'a'.repeat(43)}`],
    ] as const) {
      victim.jar.set('__Host-myzum-trip', trip);
      await fails(victim, `/auth/callback?${query}`);
    }
    // Sin haber salido de aquí, nada.
    await fails(new Browser(), `/auth/callback?code=abc&state=${attacker}`);
    const forged = new Browser();
    forged.jar.set('__Host-myzum-trip', '.');
    await fails(forged, '/auth/callback?code=abc&state=');
    expect(calls).toEqual([]);
  });

  it.each([
    ['sin token', { error: 'bad_verification_code' }, undefined],
    ['un token con saltos de línea', { access_token: 'a\r\nX: y' }, undefined],
    ['un id que no es un número', undefined, { id: '42', login: 'ada', type: 'User' }],
    ['un id negativo', undefined, { id: -42, login: 'ada', type: 'User' }],
    ['un nombre imposible', undefined, { id: 42, login: '<b>', type: 'User' }],
    ['una organización', undefined, { id: 42, login: 'ada', type: 'Organization' }],
    ['nada', null, null],
  ])('si GitHub devuelve %s, no entra', async (_name, token, user) => {
    if (token !== undefined) granted = token;
    if (user !== undefined) profile = user;
    const b = new Browser();
    const state = (await b.leave()).searchParams.get('state')!;
    await fails(b, `/auth/callback?code=abc&state=${state}`);
  });

  it('si GitHub se corta a medias, su token también se revoca', async () => {
    profile = new Error('sin red');
    const b = new Browser();
    const state = (await b.leave()).searchParams.get('state')!;
    await fails(b, `/auth/callback?code=abc&state=${state}`);
    expect(calls.filter((c) => c.init.method === 'DELETE')).toHaveLength(1);
  });

  it('ningún parámetro cambia a dónde se vuelve', async () => {
    const b = new Browser();
    const state = (await b.leave()).searchParams.get('state')!;
    const res = await b.go(
      `/auth/callback?code=a&state=${state}&next=//evil.test&redirect_uri=//evil`,
    );
    expect(res.headers.get('Location')).toBe('/');
  });

  it('los fallos de GitHub no dejan nada en el registro', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    granted = { error: 'CANARY' };
    await new Browser().signIn();
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

describe('sesión', () => {
  it('entrar de nuevo estrena token: el anterior ya no vale (T21)', async () => {
    const b = new Browser();
    await b.signIn();
    const stolen = new Browser();
    for (const [k, v] of b.jar) stolen.jar.set(k, v);
    expect((await stolen.me()).user).not.toBeNull();
    await b.signIn();
    expect((await stolen.me()).user).toBeNull();
    expect((await b.me()).user).not.toBeNull();
  });

  it('caduca a los siete días', async () => {
    const b = new Browser();
    await b.signIn();
    const real = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(real + SESSION_MS - 60_000);
    expect((await b.me()).user).not.toBeNull();
    clock.mockReturnValue(real + SESSION_MS + 60_000);
    expect((await b.me()).user).toBeNull();
    clock.mockRestore();
  });

  it('al entrar cualquiera se tiran las caducadas de todos', async () => {
    const b = new Browser();
    await b.signIn();
    await env.DB.prepare('UPDATE sessions SET created_at = 1, expires_at = 2').run();
    profile = { id: 41, login: 'otra', type: 'User' };
    await new Browser().signIn();
    expect(await sessions()).toBe(1);
  });

  it('un token inventado, vacío o el propio hash no abren nada', async () => {
    const b = new Browser();
    await b.signIn();
    const hash = await sha256Hex(b.jar.get('__Host-myzum-session')!);
    for (const token of ['', 'x', 'A'.repeat(43), hash, "' OR 1=1 --"]) {
      const other = new Browser();
      other.jar.set('__Host-myzum-session', encodeURIComponent(token));
      expect((await other.me()).user, token).toBeNull();
    }
  });

  it('no se acumulan más de diez por cuenta', async () => {
    profile = { id: 41, login: 'solo', type: 'User' };
    const first = new Browser();
    await first.signIn();
    for (let i = 0; i < MAX_SESSIONS; i++) await new Browser().signIn();
    expect((await first.me()).user).toBeNull();
    const n = await env.DB.prepare(
      'SELECT count(*) AS n FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE a.github_user_id = 41',
    ).first('n');
    expect(n).toBe(MAX_SESSIONS);
  });

  it('salir la borra del servidor, no solo del navegador', async () => {
    const b = new Browser();
    await b.signIn();
    const copy = new Browser();
    for (const [k, v] of b.jar) copy.jar.set(k, v);
    const csrf = (await b.me()).user!.csrf;
    const res = await b.go('/auth/logout', {
      method: 'POST',
      headers: { Origin: BASE, 'X-Myzum-CSRF': csrf },
    });
    expect(res.status).toBe(204);
    expect(b.jar.size).toBe(0);
    expect((await copy.me()).user).toBeNull();
  });
});

describe('peticiones desde otra web (T19)', () => {
  it('sin Origin propio o sin el token, no se hace nada', async () => {
    const b = new Browser();
    await b.signIn();
    const csrf = (await b.me()).user!.csrf;
    const other = new Browser();
    await other.signIn();
    const foreign = (await other.me()).user!.csrf;
    const tries: Record<string, string>[] = [
      {},
      { Origin: BASE },
      { 'X-Myzum-CSRF': csrf },
      { Origin: 'https://evil.test', 'X-Myzum-CSRF': csrf },
      { Origin: 'null', 'X-Myzum-CSRF': csrf },
      { Origin: 'http://myzum.test', 'X-Myzum-CSRF': csrf },
      { Origin: `${BASE}.evil.test`, 'X-Myzum-CSRF': csrf },
      { Origin: BASE, 'X-Myzum-CSRF': '' },
      { Origin: BASE, 'X-Myzum-CSRF': foreign },
    ];
    for (const headers of tries) {
      const res = await b.go('/auth/logout', { method: 'POST', headers });
      expect([res.status, await res.json()], JSON.stringify(headers)).toEqual([
        403,
        { error: 'forbidden' },
      ]);
    }
    expect((await b.me()).user).not.toBeNull();
  });

  it('sin sesión, 401; y salir no se puede hacer con un enlace', async () => {
    const res = await new Browser().go('/auth/logout', { method: 'POST' });
    expect([res.status, await res.json()]).toEqual([401, { error: 'signed_out' }]);
    expect((await new Browser().go('/auth/logout')).status).toBe(404);
  });

  it('el token contra CSRF no sirve para entrar', async () => {
    const b = new Browser();
    await b.signIn();
    const thief = new Browser();
    thief.jar.set('__Host-myzum-session', (await b.me()).user!.csrf);
    expect((await thief.me()).user).toBeNull();
  });
});

describe('instancia sin GitHub App', () => {
  it('entrar no existe, y la web lo sabe', async () => {
    for (const missing of ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'] as const) {
      const b = new Browser({ [missing]: '' });
      expect((await b.go('/auth/login')).status).toBe(404);
      expect((await b.go('/auth/callback?code=a&state=b')).status).toBe(404);
      expect(await b.me()).toEqual({ canSignIn: false, user: null });
    }
  });

  it('nada de esto se guarda en ninguna caché', async () => {
    const b = new Browser();
    for (const path of ['/auth/login', '/auth/callback', '/api/me']) {
      expect((await b.go(path)).headers.get('Cache-Control'), path).toBe('no-store');
    }
  });
});
