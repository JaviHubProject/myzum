import { env } from 'cloudflare:workers';
import type { Reported } from '@myzum/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { MAX_REPORTS_PER_DAY } from '../src/db/neighbours.ts';
import { BASE, Browser, gh, GITHUB_TOKEN, ours, person } from './browser.ts';
import { validConfig } from './fixtures.ts';

const save = async (b: Browser, revision: number, slug: string, listed?: boolean, name = 'Ada') => {
  const c = validConfig('Mi ciudad');
  const res = await b.go('/api/my/page', {
    method: 'PUT',
    headers: { ...(await ours(b)), 'If-Match': `"${revision}"` },
    body: JSON.stringify({
      ...c,
      page: { ...c.page, slug, displayName: name },
      visitors: { ...c.visitors, ...(listed !== undefined && { listed }) },
    }),
  });
  return res.status;
};
const explore = async () =>
  ((await (await new Browser().go('/api/explore')).json()) as { pages: { slug: string }[] }).pages;
const status = async (path: string) => (await new Browser().go(path)).status;
const report = (slug: string, body: unknown, headers: Record<string, string> = { Origin: BASE }) =>
  new Browser().go(`/api/p/${slug}/report`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
const rows = async () =>
  (await env.DB.prepare('SELECT reason, count FROM reports').all<{ count: number }>()).results;

let ada: Browser;
let bea: Browser;
/** La misma persona, cuando además modera. */
let mod: Browser;
beforeAll(async () => {
  ada = await person(41, 'ada');
  bea = await person(42, 'bea');
  mod = new Browser({ ADMIN_GITHUB_IDS: '42' });
  for (const [k, v] of bea.jar) mod.jar.set(k, v);
});

describe('explorar (ADR 0037)', () => {
  it('solo sale quien lo pide, con lo que ya enseña en su ciudad', async () => {
    expect(await save(ada, 0, 'vecina-ada')).toBe(200);
    expect(await save(bea, 0, 'vecina-bea', true, 'Bea')).toBe(200);
    expect(await explore()).toEqual([{ slug: 'vecina-bea', name: 'Bea', title: 'Mi ciudad' }]);
    expect(await save(ada, 1, 'vecina-ada', true)).toBe(200);
    expect(await explore()).toHaveLength(2);
    // Y deja de salir en cuanto lo quita.
    expect(await save(ada, 2, 'vecina-ada', false)).toBe(200);
    expect(await explore()).toHaveLength(1);
  });

  it('un guardado que falla no cambia nada', async () => {
    expect(await save(ada, 1, 'vecina-ada', true, 'Otra')).toBe(409);
    expect(await explore()).toHaveLength(1);
  });
});

describe('denunciar', () => {
  it('se apunta el motivo y el día, y nada de quien denuncia', async () => {
    for (let i = 0; i < 3; i++) {
      expect((await report('vecina-ada', { reason: 'spam' })).status).toBe(204);
    }
    expect(await rows()).toEqual([{ reason: 'spam', count: 3 }]);
    const { results } = await env.DB.prepare('PRAGMA table_info(reports)').all<{ name: string }>();
    expect(results.map((r) => r.name)).toEqual(['page_id', 'reason', 'day', 'count']);
  });

  it('desde otra web o con otra cosa no; y no dice si la página existe', async () => {
    expect((await report('vecina-ada', { reason: 'spam' }, {})).status).toBe(403);
    expect(
      (await report('vecina-ada', { reason: 'spam' }, { Origin: 'https://otra.test' })).status,
    ).toBe(403);
    for (const bad of [null, {}, { reason: 'x' }, { reason: 'spam', text: 'hola' }]) {
      expect((await report('vecina-ada', bad)).status).toBe(400);
    }
    expect((await report('no-existe', { reason: 'spam' })).status).toBe(204);
    expect(await rows()).toEqual([{ reason: 'spam', count: 3 }]);
  });

  it('una avalancha no llena la base de datos ni gasta sus escrituras', async () => {
    await env.DB.prepare('UPDATE reports SET count = ?').bind(MAX_REPORTS_PER_DAY).run();
    await report('vecina-ada', { reason: 'spam' });
    await report('vecina-bea', { reason: 'illegal' });
    expect(await rows()).toEqual([{ reason: 'spam', count: MAX_REPORTS_PER_DAY }]);
  });
});

describe('moderar', () => {
  const block = async (b: Browser, method: string, slug = 'vecina-ada') =>
    (await b.go(`/api/admin/pages/${slug}/blocked`, { method, headers: await ours(b) })).status;

  it('para quien no modera, no existe', async () => {
    for (const b of [new Browser(), ada, bea]) {
      expect((await b.go('/api/admin/pages')).status).toBe(404);
      expect(await block(b, 'PUT')).toBe(404);
    }
    expect((await ada.me()).user).not.toHaveProperty('admin');
    expect((await mod.me()).user).toHaveProperty('admin', true);
    // Quien modera también tiene que pedirlo desde nuestra web.
    const bare = await mod.go('/api/admin/pages/vecina-ada/blocked', { method: 'PUT' });
    expect(bare.status).toBe(403);
    expect(await status('/api/p/vecina-ada')).toBe(200);
  });

  it('retirar una página la quita de todas partes; su dueña la conserva', async () => {
    expect(await save(ada, 3, 'vecina-ada', true)).toBe(200);
    expect(await block(mod, 'PUT')).toBe(204);
    for (const path of ['/api/p/vecina-ada', '/cv/vecina-ada/cv.pdf']) {
      expect(await status(path), path).toBe(404);
    }
    expect((await explore()).map((p) => p.slug)).toEqual(['vecina-bea']);
    expect((await ada.me()).user).toMatchObject({ slug: 'vecina-ada', blocked: true });
    // Guardar otra vez, o cambiar de dirección, no la devuelve.
    expect(await save(ada, 4, 'vecina-ada-2', true)).toBe(200);
    expect(await status('/api/p/vecina-ada-2')).toBe(404);
    const list = (await (await mod.go('/api/admin/pages')).json()) as { pages: Reported[] };
    expect(list.pages).toEqual([
      {
        slug: 'vecina-ada-2',
        name: 'Ada',
        title: 'Mi ciudad',
        blocked: true,
        reasons: { spam: MAX_REPORTS_PER_DAY },
      },
    ]);
    expect(await block(mod, 'DELETE', 'vecina-ada-2')).toBe(204);
    expect(await status('/api/p/vecina-ada-2')).toBe(200);
    expect(await rows()).toEqual([]);
    expect(await block(mod, 'PUT', 'no-existe')).toBe(404);
  });
});

describe('quién puede entrar', () => {
  const signIn = async (vars: object, id: number) => {
    gh.granted = { access_token: GITHUB_TOKEN };
    gh.profile = { id, login: `persona-${id}`, type: 'User' };
    const b = new Browser(vars);
    const res = await b.signIn();
    return res.headers.get('Location');
  };
  const total = async () => env.DB.prepare('SELECT count(*) AS n FROM accounts').first('n');

  it('cerrado por defecto; abierto, con un tope que no deja fuera a quien ya está', async () => {
    const before = Number(await total());
    expect(await signIn({}, 77)).toBe('/?entrar=invitacion');
    // Solo ese valor exacto lo abre.
    for (const value of ['', 'no', 'true', 'SI']) {
      expect(await signIn({ OPEN_SIGNUP: value }, 77)).toBe('/?entrar=invitacion');
    }
    const open = { OPEN_SIGNUP: 'si', MAX_ACCOUNTS: String(before + 1) };
    expect(await signIn(open, 77)).toBe('/');
    expect(await signIn(open, 78)).toBe('/?entrar=completo');
    expect(await signIn(open, 77)).toBe('/');
    expect(await total()).toBe(before + 1);
  });
});

describe('límites de frecuencia', () => {
  it('frenan a quien pide demasiado, sin que su dirección salga de ahí', async () => {
    const keys: string[] = [];
    const limiter = (left: number) => ({
      limit: ({ key }: { key: string }) => {
        keys.push(key);
        return Promise.resolve({ success: left-- > 0 });
      },
    });
    const b = new Browser({
      LIMIT_READ: limiter(2),
      LIMIT_RARE: limiter(1),
      LIMIT_WRITE: limiter(0),
    });
    const ip = { 'CF-Connecting-IP': '203.0.113.7' };
    const get = async () => (await b.go('/api/explore', { headers: ip })).status;
    expect([await get(), await get(), await get()]).toEqual([200, 200, 429]);
    const res = await b.go('/auth/login', { headers: ip });
    expect([res.status, res.headers.get('Retry-After')]).toEqual([429, '60']);
    expect(await res.json()).toEqual({ error: 'slow_down' });
    for (const path of ['/api/my/page', '/api/my/invites', '/api/admin/pages/x/blocked']) {
      expect((await b.go(path, { method: 'DELETE', headers: ip })).status, path).toBe(429);
    }
    expect(new Set(keys).size).toBeGreaterThan(1);
    for (const key of keys) expect(key).toMatch(/^[0-9a-f]{64}$/);
    // Los avisos de GitHub no se frenan: vienen todos del mismo sitio.
    expect((await b.go('/webhooks/github', { method: 'POST', headers: ip })).status).toBe(404);
  });
});
