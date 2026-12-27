import { runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { accountId, pageId } from '@myzum/shared';
import type { AccountId } from '@myzum/shared';
import { beforeAll, describe, expect, it } from 'vitest';
import { createAccount, createPage, deleteAccount, HOLD_MS, renamePage } from '../src/db/index.ts';
import { pageOfGithub } from '../src/db/repos.ts';
import { newPageId } from '../src/ids.ts';
import { DAILY } from '../src/page/page-do.ts';
import { pageStub } from '../src/page/page-stub.ts';
import { BASE, Browser, ours, person } from './browser.ts';
import { validConfig } from './fixtures.ts';

type Loaded = { revision: number; config: { page: Record<string, unknown> } | null };
const configFor = (slug: string, title = 'Mi ciudad') => {
  const c = validConfig(title);
  return { ...c, page: { ...c.page, slug } };
};
const load = async (b: Browser) => {
  const { revision, config } = (await (await b.go('/api/my/page')).json()) as Loaded;
  return { revision, config };
};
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

  it('lo que crece por encima del tope no llega a ocupar una dirección', async () => {
    const config = configFor('demasiado');
    const big = { ...config, projects: [] as unknown[] };
    const filler = 'あ'.repeat(390);
    // Mide poco escrito así, y más con sus valores por defecto.
    for (let i = 0; i < 50; i++) {
      big.projects.push({
        ...config.projects[0]!,
        id: `p-${i}`,
        summary: { es: filler, en: filler },
        rooms: Array.from({ length: 12 }, (_, r) => ({
          id: `r-${r}`,
          kind: 'backend',
          name: { es: 'あ'.repeat(40), en: 'あ'.repeat(40) },
        })),
        sources: Array.from({ length: 5 }, () => ({
          connector: 'github',
          repoId: 1,
          repoVisibility: 'public',
        })),
      });
    }
    let raw = JSON.stringify(big);
    while (new TextEncoder().encode(raw).length > 256 * 1024) {
      big.projects.pop();
      raw = JSON.stringify(big);
    }
    // Bea aún no tiene página: tampoco se le crea una vacía.
    expect((await put(bea, raw, 0)).status).toBe(400);
    expect((await bea.me()).user?.slug).toBeNull();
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
    // Tampoco escribiendo: los ids ajenos se ignoran y cada uno toca lo suyo.
    const ids = `pageId=${row!.id}&accountId=${row!.account_id}&slug=ada-nueva`;
    const foreign = { 'X-Page-Id': row!.id, 'X-Account-Id': row!.account_id };
    const headers = { ...(await ours(bea)), ...foreign, 'If-Match': '"0"' };
    const body = JSON.stringify(configFor('de-paso', 'De Bea'));
    const wrote = await bea.go(`/api/my/page?${ids}`, { method: 'PUT', headers, body });
    expect(await wrote.json()).toEqual({ revision: 1 });
    expect(await load(ada)).toEqual(before);
    const gone = await bea.go(`/api/my/account?${ids}`, { method: 'DELETE', headers });
    expect(gone.status).toBe(204);
    expect(await load(ada)).toEqual(before);
    expect((await visit('ada-nueva')).status).toBe(200);
    bea = await person(42, 'bea');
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
    // Una reservada tampoco se puede.
    expect(await put(bea, configFor('admin'), 1)).toMatchObject({
      status: 400,
      body: { issues: [{ path: 'page.slug' }] },
    });
    expect((await load(bea)).revision).toBe(1);
  });
});

describe('peticiones a la vez', () => {
  it('dos cambios de dirección: gana uno, y lo guardado y la dirección coinciden', async () => {
    const start = await load(bea);
    const results = await Promise.all(
      ['bea-uno', 'bea-dos'].map((s) => put(bea, configFor(s, s), start.revision)),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const won = results[0]!.status === 200 ? 'bea-uno' : 'bea-dos';
    expect(await slugOf(bea)).toBe(won);
    expect((await load(bea)).config?.page).toMatchObject({ slug: won, title: { es: won } });
    expect((await visit(won)).status).toBe(200);
  });

  it('cambiar la dirección exige que siga siendo la de antes', async () => {
    const me = await env.DB.prepare('SELECT id FROM accounts WHERE github_user_id = 42').first(
      'id',
    );
    const account = accountId.parse(me);
    const now = (await slugOf(bea))!;
    expect(await renamePage(env.DB, account, 'otra-de-antes', 'bea-tres', 1)).toBe(false);
    expect(await slugOf(bea)).toBe(now);
    expect(await renamePage(env.DB, account, now, 'bea-tres', 1)).toBe(true);
    // La del índice manda, aunque lo guardado diga otra.
    expect((await load(bea)).config?.page['slug']).toBe('bea-tres');
    const seen = (await (await visit('bea-tres')).json()) as { page: { slug: string } };
    expect(seen.page.slug).toBe('bea-tres');
  });

  it('dos primeros guardados: uno crea la página y el otro se entera', async () => {
    const cleo = await person(41, 'ada');
    await cleo.go('/api/my/account', { method: 'DELETE', headers: await ours(cleo) });
    ada = await person(41, 'ada');
    const both = await Promise.all(['ada-uno', 'ada-dos'].map((s) => put(ada, configFor(s), 0)));
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(both.find((r) => r.status === 409)?.body).toEqual({ error: 'stale' });
    const { revision } = await load(ada);
    expect((await put(ada, configFor('ada-nueva'), revision)).status).toBe(200);
  });

  it('un guardado en camino no revive una página borrada', async () => {
    // Una página suelta: la de Bea se queda como está.
    const stub = pageStub(env, newPageId());
    expect((await stub.putConfig(JSON.stringify(configFor('suelta')), 0)).ok).toBe(true);
    await stub.erase();
    expect(await stub.putConfig(JSON.stringify(configFor('suelta')), 0)).toEqual({
      ok: false,
      error: 'erased',
    });
    expect(await stub.getForOwner()).toMatchObject({ revision: 0, config: null, cvPages: 0 });
    expect(await stub.getPublicPage()).toBeNull();
  });
});

const slugOf = async (b: Browser) => (await b.me()).user?.slug;

describe('direcciones que se dejan (ADR 0037)', () => {
  const WEEK = 7 * 24 * 60 * 60 * 1000 + 1;
  const owner = (githubUserId: number) =>
    createAccount(env.DB, { githubUserId, githubLogin: `persona-${githubUserId}` }, 1);
  const free = (account: AccountId, slug: string, now = 2) =>
    createPage(env.DB, account, slug, now).then(
      () => true,
      () => false,
    );

  it('al cambiar de dirección, la anterior espera a su dueña, no a otra persona', async () => {
    const [eva, fran] = [await owner(501), await owner(502)];
    await createPage(env.DB, eva, 'eva-uno', 1);
    expect(await renamePage(env.DB, eva, 'eva-uno', 'eva-dos', 1)).toBe(true);
    expect(await free(fran, 'eva-uno')).toBe(false);
    expect(await free(fran, 'fran-uno')).toBe(true);
    await expect(renamePage(env.DB, fran, 'fran-uno', 'eva-uno', 2)).rejects.toThrow();
    expect(await renamePage(env.DB, eva, 'eva-dos', 'eva-uno', 3)).toBe(true);
    // Pasado el plazo, para quien la quiera.
    await expect(renamePage(env.DB, fran, 'fran-uno', 'eva-dos', HOLD_MS)).rejects.toThrow();
    expect(await renamePage(env.DB, fran, 'fran-uno', 'eva-dos', HOLD_MS + 4)).toBe(true);
  });

  it('un cambio que no llega a hacerse no guarda nada', async () => {
    const gema = await owner(503);
    await createPage(env.DB, gema, 'gema-uno', 1);
    expect(await renamePage(env.DB, gema, 'gema-otra', 'gema-dos', 1)).toBe(false);
    expect(await free(await owner(504), 'gema-otra')).toBe(true);
  });

  it('solo se guardan las tres últimas: no sirve para quedarse con todas', async () => {
    const [hugo, ines] = [await owner(505), await owner(506)];
    await createPage(env.DB, hugo, 'hugo-0', 1);
    for (let i = 0; i < 5; i++) {
      await renamePage(env.DB, hugo, `hugo-${i}`, `hugo-${i + 1}`, i + 1);
    }
    const held = env.DB.prepare('SELECT slug FROM held_slugs WHERE account_id = ? ORDER BY slug');
    const { results } = await held.bind(hugo).all<{ slug: string }>();
    expect(results.map((r) => r.slug)).toEqual(['hugo-2', 'hugo-3', 'hugo-4']);
    expect(await free(ines, 'hugo-0', 9)).toBe(true);
  });

  it('al borrar la cuenta también, y sin que quede su número de GitHub', async () => {
    const juan = await owner(507507);
    await createPage(env.DB, juan, 'juan-uno', 1);
    // Con enlaces ya repartidos: la página tiene más de una semana.
    await deleteAccount(env.DB, juan, WEEK);
    expect(await free(await owner(508), 'juan-uno', WEEK)).toBe(false);
    const row = await env.DB.prepare("SELECT * FROM held_slugs WHERE slug = 'juan-uno'").first();
    expect(JSON.stringify(row)).not.toContain('507507');
    expect(row).toMatchObject({ account_id: null });
    expect(await free(await owner(507507), 'juan-uno', WEEK)).toBe(true);
  });

  it('crear y borrar sin parar no acapara direcciones', async () => {
    const kai = await owner(509);
    await createPage(env.DB, kai, 'kai-uno', 1);
    await deleteAccount(env.DB, kai, WEEK - 1);
    expect(await free(await owner(510), 'kai-uno', WEEK)).toBe(true);
  });
});

describe('lo que se puede escribir en un día', () => {
  it('una página que guarda sin parar se frena, y no cambia de dirección', async () => {
    const start = await load(bea);
    const stub = pageStub(env, (await pageOfGithub(env.DB, 42))!);
    const day = Math.floor(Date.now() / 86_400_000);
    await runInDurableObject(stub, (_, state) => {
      state.storage.kv.put('saves-today', { day, count: DAILY.saves - 1 });
    });
    const slug = (await slugOf(bea))!;
    const once = await put(bea, configFor(slug, 'La última de hoy'), start.revision);
    expect(once.status).toBe(200);
    for (const to of [slug, 'bea-de-mas']) {
      const res = await put(bea, configFor(to, 'Una de más'), start.revision + 1);
      expect([res.status, res.body]).toEqual([429, { error: 'slow_down' }]);
    }
    expect(await slugOf(bea)).toBe(slug);
    expect((await load(bea)).config?.page).toMatchObject({ title: { es: 'La última de hoy' } });
    await runInDurableObject(stub, (_, state) => {
      state.storage.kv.put('saves-today', { day: day - 1, count: DAILY.saves });
    });
    expect((await put(bea, configFor(slug, 'Mañana'), start.revision + 1)).status).toBe(200);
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
    expect(kept.config).not.toBeNull();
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
    expect(await pageStub(env, pageId.parse(row)).getForOwner()).toMatchObject({
      revision: 0,
      config: null,
      cvPages: 0,
    });
    expect(await load(bea)).toEqual(kept);
    // Volver a entrar es empezar de cero.
    expect(await load(await person(41, 'ada'))).toEqual({ revision: 0, config: null });
  });

  it('el índice dice qué página tenía en ese momento, por si nació mientras se borraba', async () => {
    const account = await createAccount(env.DB, { githubUserId: 77, githubLogin: 'dana' }, 1);
    const id = await createPage(env.DB, account, 'ciudad-dana', 1);
    expect(await deleteAccount(env.DB, account, 1)).toBe(id);
    expect(await deleteAccount(env.DB, account, 1)).toBeNull();
  });
});
