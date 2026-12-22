import { env } from 'cloudflare:workers';
import { pageId } from '@myzum/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { pageStub } from '../src/page/page-stub.ts';
import { BASE, Browser, ours, person } from './browser.ts';
import { validConfig } from './fixtures.ts';

type Loaded = { revision: number; config: { page: Record<string, unknown> } | null };
const configFor = (slug: string, title = 'Mi ciudad') => {
  const c = validConfig(title);
  return { ...c, page: { ...c.page, slug } };
};
const load = async (b: Browser) => (await (await b.go('/api/my/page')).json()) as Loaded;
const put = async (b: Browser, config: unknown, revision: number | string, extra = {}) => {
  const res = await b.go('/api/my/page', {
    method: 'PUT',
    headers: { ...(await ours(b)), 'If-Match': `"${revision}"`, ...extra },
    body: typeof config === 'string' ? config : JSON.stringify(config),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};
const visit = (slug: string) => new Browser().go(`/api/p/${slug}`);

let ada: Browser;
let bea: Browser;
beforeAll(async () => {
  ada = await person(41, 'ada');
  bea = await person(42, 'bea');
});

describe('mi página', () => {
  it('nace al guardar por primera vez y se ve en su dirección', async () => {
    expect(await load(ada)).toEqual({ revision: 0, config: null });
    expect(await put(ada, configFor('ciudad-ada'), 0)).toEqual({
      status: 200,
      body: { revision: 1 },
    });
    expect((await ada.me()).user?.slug).toBe('ciudad-ada');
    expect((await visit('ciudad-ada')).status).toBe(200);
    const mine = await load(ada);
    expect(mine.revision).toBe(1);
    // El dueño lo pone la sesión, no el archivo.
    expect(mine.config?.page).toMatchObject({ slug: 'ciudad-ada', ownerLogin: 'ada' });
  });

  it('lo guardado con otra pestaña abierta no se pisa', async () => {
    expect((await put(ada, configFor('ciudad-ada', 'Dos'), 1)).body).toEqual({ revision: 2 });
    for (const old of [0, 1, 3]) {
      expect(await put(ada, configFor('ciudad-ada', 'Vieja'), old)).toEqual({
        status: 409,
        body: { error: 'stale' },
      });
      // Tampoco cambiando de dirección a la vez.
      expect((await put(ada, configFor('ada-otra', 'Vieja'), old)).body).toEqual({
        error: 'stale',
      });
    }
    expect((await load(ada)).config?.page['title']).toEqual({ es: 'Dos' });
    expect((await visit('ada-otra')).status).toBe(404);
  });

  it('sin decir sobre qué revisión, o con otra cosa, no guarda', async () => {
    for (const bad of ['', '*', '-1', '1.5', '2" , "2', '99999999999']) {
      expect((await put(ada, configFor('ciudad-ada'), bad)).status, bad).toBe(400);
    }
  });

  it('dice dónde está el fallo, sin devolver lo escrito', async () => {
    const config = configFor('ciudad-ada');
    config.projects[0]!.name = 'CANARY<img src=x>'.repeat(9);
    const { status, body } = await put(ada, config, 2);
    expect(status).toBe(400);
    expect(body).toMatchObject({ error: 'invalid', issues: [{ path: 'projects.0.name' }] });
    expect(JSON.stringify(body)).not.toContain('CANARY');
    for (const raw of ['', '{', '[]', '{"__proto__":{}}', 'null']) {
      expect((await put(ada, raw, 2)).status, raw).toBe(400);
    }
    expect((await load(ada)).revision).toBe(2);
  });

  it('se puede cambiar de dirección; la anterior deja de existir', async () => {
    expect((await put(ada, configFor('ada-nueva'), 2)).body).toEqual({ revision: 3 });
    expect((await visit('ada-nueva')).status).toBe(200);
    expect((await visit('ciudad-ada')).status).toBe(404);
  });
});

describe('aislamiento entre dos dueños (T1)', () => {
  it('nadie ve ni toca la página de otro, diga lo que diga la petición', async () => {
    const before = await load(ada);
    expect(await load(bea)).toEqual({ revision: 0, config: null });
    const row = await env.DB.prepare(
      "SELECT p.id, p.account_id FROM pages p WHERE p.slug = 'ada-nueva'",
    ).first<{ id: string; account_id: string }>();
    // Ids ajenos por todas partes: ruta, consulta, cabeceras y cuerpo.
    for (const path of [
      `/api/my/page?pageId=${row!.id}&accountId=${row!.account_id}&slug=ada-nueva`,
      `/api/my/page/${row!.id}`,
      `/api/my/page/ada-nueva`,
    ]) {
      const res = await bea.go(path, { headers: { 'X-Page-Id': row!.id } });
      const body: unknown = await res.json();
      expect(body, path).toEqual(res.ok ? { revision: 0, config: null } : { error: 'not_found' });
    }
    // Pedir la dirección de otro no se la quita.
    for (const revision of [0, before.revision]) {
      const taken = await put(bea, configFor('ada-nueva', 'Robada'), revision);
      expect(taken.status).toBe(409);
    }
    expect(await load(ada)).toEqual(before);
    const withId = { ...configFor('ciudad-bea'), pageId: row!.id };
    expect((await put(bea, withId, 0)).status).toBe(400);
  });

  it('con página propia tampoco: ni al renombrarla', async () => {
    expect((await put(bea, configFor('ciudad-bea', 'De Bea'), 0)).status).toBe(200);
    const before = await load(ada);
    expect(await put(bea, configFor('ada-nueva', 'Robada'), 1)).toEqual({
      status: 409,
      body: { error: 'slug_unavailable' },
    });
    expect(await load(ada)).toEqual(before);
    expect((await load(bea)).config?.page).toMatchObject({ slug: 'ciudad-bea', ownerLogin: 'bea' });
    // Reservada u ocupada: la misma respuesta.
    expect((await put(bea, configFor('ciudad-bea'), 1)).status).toBe(200);
  });
});

describe('quién puede', () => {
  it('sin sesión no se lee, ni se guarda, ni se borra', async () => {
    const nobody = new Browser();
    for (const [path, method] of [
      ['/api/my/page', 'GET'],
      ['/api/my/page', 'PUT'],
      ['/api/my/account', 'DELETE'],
    ] as const) {
      const res = await nobody.go(path, { method, headers: { Origin: BASE } });
      expect([res.status, await res.json()], method).toEqual([401, { error: 'signed_out' }]);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    }
  });

  it('desde otra web, aunque se esté dentro, tampoco (T19)', async () => {
    const before = await load(ada);
    const good = await ours(ada);
    for (const headers of [
      {},
      { Origin: BASE },
      { 'X-Myzum-CSRF': good['X-Myzum-CSRF']! },
      { ...good, Origin: 'https://evil.test' },
    ]) {
      for (const [path, method] of [
        ['/api/my/page', 'PUT'],
        ['/api/my/account', 'DELETE'],
      ] as const) {
        const res = await ada.go(path, { method, headers, body: method === 'PUT' ? '{}' : null });
        expect(res.status, method).toBe(403);
      }
    }
    expect(await load(ada)).toEqual(before);
  });

  it('el editor sale igual se esté dentro o no', async () => {
    const [a, b] = await Promise.all([ada.go('/editar'), new Browser().go('/editar')]);
    expect(a.status).toBe(200);
    expect(await a.text()).toBe(await b.text());
  });
});

describe('borrar la cuenta', () => {
  it('no deja nada, y no toca a los demás', async () => {
    const other = await person(41, 'ada');
    const kept = await load(bea);
    const row = await env.DB.prepare("SELECT id FROM pages WHERE slug = 'ada-nueva'").first('id');
    const res = await ada.go('/api/my/account', { method: 'DELETE', headers: await ours(ada) });
    expect(res.status).toBe(204);
    expect(ada.jar.has('__Host-myzum-session')).toBe(false);
    // Las demás sesiones suyas también se cierran.
    expect((await other.me()).user).toBeNull();
    expect((await visit('ada-nueva')).status).toBe(404);
    for (const sql of [
      'SELECT count(*) AS n FROM accounts WHERE github_user_id = 41',
      "SELECT count(*) AS n FROM pages WHERE slug = 'ada-nueva'",
    ] as const) {
      // eslint-disable-next-line no-restricted-syntax -- consultas fijas de este test
      expect(await env.DB.prepare(sql).first('n')).toBe(0);
    }
    expect(await pageStub(env, pageId.parse(row)).getForOwner()).toEqual({
      revision: 0,
      config: null,
    });
    expect(await load(bea)).toEqual(kept);
    // Volver a entrar es empezar de cero.
    expect(await load(await person(41, 'ada'))).toEqual({ revision: 0, config: null });
  });
});
