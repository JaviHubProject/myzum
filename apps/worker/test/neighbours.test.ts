import { env } from 'cloudflare:workers';
import type { Reported } from '@myzum/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { runInDurableObject } from 'cloudflare:test';
import { accountId, pageId } from '@myzum/shared';
import { describePage, MAX_REPORTS_PER_DAY, MAX_SAME_PER_DAY } from '../src/db/neighbours.ts';
import { BAN_MS, pageOfAccount } from '../src/db/index.ts';
import { pageStub } from '../src/page/page-stub.ts';
import { networkOf } from '../src/security/limits.ts';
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

const signIn = async (vars: object, id: number) => {
  gh.granted = { access_token: GITHUB_TOKEN };
  gh.profile = { id, login: `persona-${id}`, type: 'User' };
  const b = new Browser(vars);
  const res = await b.signIn();
  return res.headers.get('Location');
};

const accountOfAda = async () =>
  accountId.parse(
    await env.DB.prepare('SELECT id FROM accounts WHERE github_user_id = 41').first('id'),
  );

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

  it('un guardado viejo que llega tarde no vuelve a sacarla', async () => {
    const account = await accountOfAda();
    const old = { listed: true, name: 'Vieja', title: 'x' };
    await describePage(env.DB, account, 2, old);
    expect(await explore()).toHaveLength(1);
    await describePage(env.DB, account, 3, old);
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
    const spam = (n: number) => env.DB.prepare('UPDATE reports SET count = ?').bind(n).run();
    // Contra una sola página, se deja de contar pronto y las demás no se pierden.
    await spam(MAX_SAME_PER_DAY);
    await report('vecina-ada', { reason: 'spam' });
    await report('vecina-bea', { reason: 'illegal' });
    expect(await rows()).toHaveLength(2);
    expect(await rows()).toContainEqual({ reason: 'spam', count: MAX_SAME_PER_DAY });
    await env.DB.prepare("DELETE FROM reports WHERE reason = 'illegal'").run();
    await spam(MAX_REPORTS_PER_DAY);
    await report('vecina-bea', { reason: 'illegal' });
    expect(await rows()).toEqual([{ reason: 'spam', count: MAX_REPORTS_PER_DAY }]);
  });
});

describe('moderar', () => {
  const find = async (slug: string) => {
    const res = await mod.go(`/api/admin/pages/${slug}`);
    return res.ok ? ((await res.json()) as Reported) : null;
  };
  const block = async (b: Browser, method: string, slug = 'vecina-ada', mark?: string) => {
    const seen = mark ?? (await find(slug))?.mark ?? 'x';
    const headers = { ...(await ours(b)), 'If-Match': `"${seen}"` };
    return (await b.go(`/api/admin/pages/${slug}/blocked`, { method, headers })).status;
  };

  it('para quien no modera, no existe', async () => {
    for (const b of [new Browser(), ada, bea]) {
      expect((await b.go('/api/admin/pages')).status).toBe(404);
      expect((await b.go('/api/admin/pages/vecina-ada')).status).toBe(404);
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
        mark: expect.stringMatching(/^[0-9a-f]{32}$/) as string,
        blocked: true,
        reasons: { spam: MAX_REPORTS_PER_DAY },
      },
    ]);
    expect(await block(mod, 'DELETE', 'vecina-ada-2')).toBe(204);
    expect(await status('/api/p/vecina-ada-2')).toBe(200);
    expect(await rows()).toEqual([]);
    expect(await block(mod, 'PUT', 'no-existe')).toBe(404);
    const { results } = await env.DB.prepare(
      'SELECT by_github_id, blocked FROM moderation ORDER BY at',
    ).all();
    expect(results).toEqual([
      { by_github_id: 42, blocked: 1 },
      { by_github_id: 42, blocked: 0 },
    ]);
  });

  it('solo cae sobre la página que se ha visto, y no enseña su id', async () => {
    const seen = (await find('vecina-ada-2'))!;
    const ids = await env.DB.prepare('SELECT id FROM pages').all<{ id: string }>();
    for (const { id } of ids.results) expect(JSON.stringify(seen)).not.toContain(id.slice(0, 12));
    expect(await block(mod, 'PUT', 'vecina-bea', seen.mark)).toBe(409);
    expect(await status('/api/p/vecina-bea')).toBe(200);
  });

  it('retirada, no abre el directo aunque alguien ya estuviera llegando', async () => {
    const account = await accountOfAda();
    const stub = pageStub(env, pageId.parse((await pageOfAccount(env.DB, account))?.id));
    const hash = 'a'.repeat(64);
    await stub.createInvite({ label: 'RR. HH.', mode: 'full', days: 1 }, hash);
    expect(await stub.getLive(hash)).toHaveProperty('until');
    expect(await block(mod, 'PUT', 'vecina-ada-2')).toBe(204);
    expect(await stub.getLive(hash)).toBe('no_page');
    const open = await runInDurableObject(stub, (page) =>
      page.fetch(new Request('https://x', { headers: { 'X-Myzum-Code-Hash': hash } })),
    );
    expect(open.status).toBe(404);
  });

  it('borrar la cuenta y volver no la devuelve, ni a ella ni a su dirección', async () => {
    const bye = await ada.go('/api/my/account', { method: 'DELETE', headers: await ours(ada) });
    expect(bye.status).toBe(204);
    for (const vars of [{}, { OPEN_SIGNUP: 'si' }]) {
      expect(await signIn(vars, 41)).toBe('/?entrar=invitacion');
    }
    expect(await save(bea, 1, 'vecina-ada-2')).toBe(409);
    const until = Number(await env.DB.prepare('SELECT until FROM bans').first('until'));
    expect(until).toBeGreaterThan(Date.now() + BAN_MS - 60_000);
    await env.DB.prepare('UPDATE bans SET until = 1').run();
    expect(await signIn({}, 41)).toBe('/');
  });

  it('borrar la cuenta sin nada pendiente no deja ningún veto', async () => {
    await env.DB.prepare('DELETE FROM bans').run();
    const back = await person(41, 'ada');
    expect(await save(back, 0, 'vecina-nueva')).toBe(200);
    await back.go('/api/my/account', { method: 'DELETE', headers: await ours(back) });
    expect(await env.DB.prepare('SELECT count(*) AS n FROM bans').first('n')).toBe(0);
  });
});

describe('quién puede entrar', () => {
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
    // Un aluvión de cuentas no deja fuera a quien está invitado por su nombre.
    expect(await signIn({ ...open, INVITED_GITHUB_IDS: '79' }, 79)).toBe('/');
  });
});

describe('quién responde', () => {
  it('solo sale si es un usuario de GitHub', async () => {
    const about = async (vars: object) => (await new Browser(vars).go('/api/about')).json();
    expect(await about({ OPERATOR_LOGIN: 'ada-demo' })).toEqual({
      operator: { name: 'ada-demo', url: 'https://github.com/ada-demo' },
    });
    for (const bad of [undefined, '', 'a/b', '"><b>']) {
      expect(await about({ OPERATOR_LOGIN: bad })).toEqual({ operator: null });
    }
  });
});

describe('límites de frecuencia', () => {
  it('en IPv6 se cuenta por red, se escriba como se escriba', () => {
    const same = ['2001:db8:0:1::1', '2001:0DB8:0000:0001:ffff:1:2:3', '2001:db8:0:1:a::'];
    expect(new Set(same.map(networkOf))).toEqual(new Set(['2001:db8:0:1']));
    expect(networkOf('2001:db8:0:2::1')).not.toBe(networkOf(same[0]!));
    expect(networkOf('::1')).toBe('0:0:0:0');
    expect(networkOf('203.0.113.7')).toBe('203.0.113.7');
  });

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
