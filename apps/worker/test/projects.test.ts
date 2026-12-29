import { env } from 'cloudflare:workers';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { COPY_MS } from '../src/db/repos.ts';
import { Browser, gh, GITHUB_TOKEN, person, SECRET } from './browser.ts';
import { deliver, repository, workflowRun } from './github.ts';

const repo = (over: object = {}) => ({
  id: 900,
  name: 'tienda',
  private: false,
  fork: false,
  description: 'Vende  cosas.\u202E\nCANARY-segunda-linea',
  language: 'TypeScript',
  homepage: 'https://tienda.example/',
  owner: { id: 41, login: 'ada', email: 'CANARY@correo.test' },
  default_branch: 'CANARY-rama',
  ...over,
});
let ada: Browser;
beforeAll(async () => {
  ada = await person(41, 'ada');
});
beforeEach(() => {
  gh.calls = [];
  gh.api = {};
});
const get = async (path: string, b = ada) => {
  const res = await b.go(path);
  const body = await res.text();
  expect(body).not.toContain('CANARY');
  return { status: res.status, body: JSON.parse(body) as unknown };
};

describe('elegir qué construir (ADR 0039)', () => {
  it('salen sus repos públicos, y nada más que lo que se enseña', async () => {
    gh.api['/users/ada/repos'] = [
      repo(),
      repo({ id: 901, name: 'sin-nada', description: null, language: null }),
      repo({ id: 902, private: true }),
      repo({ id: 903, private: undefined }),
      repo({ id: 904, fork: true }),
      // El nombre de usuario ha cambiado de manos: estos ya no son suyos.
      repo({ id: 905, owner: { id: 9, login: 'ada' } }),
      repo({ id: 906, name: '../raro' }),
      null,
    ];
    expect(await get('/api/my/projects')).toEqual({
      status: 200,
      body: {
        projects: [
          { id: 900, name: 'tienda', about: 'Vende  cosas.', language: 'TypeScript' },
          { id: 901, name: 'sin-nada' },
        ],
      },
    });
    const [call] = gh.calls;
    expect(call!.url).toMatch(/^https:\/\/api\.github\.com\/users\/ada\/repos\?/);
    expect(call!.init.redirect).toBe('manual');
    // Las claves, solo a GitHub y nunca en la respuesta.
    const sent = new Headers(call!.init.headers).get('Authorization');
    expect(sent).toBe(`Basic ${btoa(`Iv1.demo:${SECRET}`)}`);
  });

  it('de cada uno, su texto, sus lenguajes principales y sus enlaces', async () => {
    gh.api['/repositories/900'] = repo();
    gh.api['/repositories/900/languages'] = { CSS: 900, TypeScript: 9000, Shell: 10, mal: 'x' };
    expect(await get('/api/my/projects/900')).toEqual({
      status: 200,
      body: {
        id: 900,
        name: 'tienda',
        about: 'Vende  cosas.',
        stack: ['TypeScript', 'CSS'],
        links: [
          { kind: 'code', url: 'https://github.com/ada/tienda' },
          { kind: 'site', url: 'https://tienda.example/' },
        ],
        rooms: [
          'frontend',
          'backend',
          'auth',
          'database',
          'cicd',
          'security',
          'kitchen',
          'reception',
        ],
      },
    });
    // Una web que no es https no se enlaza, y sin lenguajes no se inventan.
    gh.api['/repositories/900'] = repo({ homepage: 'http://tienda.example/' });
    gh.api['/repositories/900/languages'] = {};
    expect((await get('/api/my/projects/900')).body).toMatchObject({
      links: [{ kind: 'code' }],
    });
  });

  it('ni privados, ni de otra persona, ni a través de otro id', async () => {
    for (const other of [
      repo({ private: true }),
      repo({ owner: { id: 42, login: 'bea' } }),
      repo({ id: 901 }),
    ]) {
      gh.api['/repositories/900'] = other;
      expect((await get('/api/my/projects/900')).status).toBe(404);
    }
    gh.calls = [];
    for (const bad of ['0', '-1', '1.5', 'x', '9%2F..%2F1', '1e400']) {
      expect((await get(`/api/my/projects/${bad}`)).status, bad).toBe(404);
    }
    expect(gh.calls).toEqual([]);
  });

  it('cada cuenta tiene su cupo, cambie o no de red: el de GitHub es de todos', async () => {
    const keys: string[] = [];
    const limit = ({ key }: { key: string }) => {
      keys.push(key);
      return Promise.resolve({ success: false });
    };
    const busy = new Browser({ LIMIT_GITHUB: { limit } });
    for (const [k, v] of ada.jar) busy.jar.set(k, v);
    for (const [path, ip] of [
      ['/api/my/projects', '203.0.113.7'],
      ['/api/my/projects/900', '198.51.100.9'],
    ] as const) {
      const res = await busy.go(path, { headers: { 'CF-Connecting-IP': ip } });
      expect(res.status, path).toBe(429);
    }
    expect(gh.calls).toEqual([]);
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('sin sesión no se pregunta nada; y si GitHub falla, se dice', async () => {
    for (const path of ['/api/my/projects', '/api/my/projects/900']) {
      expect((await get(path, new Browser())).status).toBe(401);
    }
    expect(gh.calls).toEqual([]);
    expect((await get('/api/my/projects')).status).toBe(502);
    // Si no acepta las claves, se pregunta como cualquiera: son datos públicos.
    for (const status of [401, 403, 429]) {
      gh.calls = [];
      gh.api['/users/ada/repos'] = status;
      expect((await get('/api/my/projects')).status).toBe(502);
      const auth = gh.calls.map((x) => new Headers(x.init.headers).has('Authorization'));
      expect(auth).toEqual([true, false]);
    }
  });
});

describe('la copia que se lee al entrar (ADR 0040)', () => {
  const enter = async (id: number, login: string, repos: unknown) => {
    gh.api[`/users/${login}/repos`] = repos;
    const b = await person(id, login);
    return b;
  };
  const age = (ms: number) =>
    env.DB.prepare('UPDATE public_repos SET read_at = read_at - ?').bind(ms).run();
  const copies = () => env.DB.prepare('SELECT count(*) n FROM public_repos').first<number>('n');
  const mine = (over: object = {}) =>
    repo({ id: 950, owner: { id: 42, login: 'bea', email: 'CANARY@correo.test' }, ...over });

  it('se pregunta con el cupo de quien entra, y luego ya no hace falta GitHub', async () => {
    const bea = await enter(42, 'bea', [mine(), mine({ id: 951, private: true })]);
    const call = gh.calls.find((x) => x.url.includes('/users/bea/repos'));
    expect(new Headers(call!.init.headers).get('Authorization')).toBe(`Bearer ${GITHUB_TOKEN}`);
    // El token se revoca después de usarlo, y no se guarda.
    const at = (part: string) => gh.calls.findIndex((x) => x.url.includes(part));
    expect(at('/applications/')).toBeGreaterThan(at('/users/bea/repos'));
    const kept = await env.DB.prepare('SELECT repos FROM public_repos').first<string>('repos');
    expect(kept).toContain('tienda');
    expect(kept).not.toMatch(/CANARY|951/);

    gh.api = {};
    gh.calls = [];
    const list = {
      projects: [{ id: 950, name: 'tienda', about: 'Vende  cosas.', language: 'TypeScript' }],
    };
    expect(await get('/api/my/projects', bea)).toEqual({ status: 200, body: list });
    expect(gh.calls).toEqual([]);
    // GitHub calla: el edificio se levanta con lo que ya se sabía.
    expect(await get('/api/my/projects/950', bea)).toMatchObject({
      status: 200,
      body: { name: 'tienda', stack: ['TypeScript'], links: [{ kind: 'code' }, { kind: 'site' }] },
    });
    // La copia es de cada cual.
    expect((await get('/api/my/projects/950')).status).toBe(502);
  });

  it('si GitHub contesta manda él, y al día la copia no vale', async () => {
    const bea = await enter(42, 'bea', [mine()]);
    // Ha dejado de ser público, o ya no existe.
    for (const now of [mine({ private: true }), 404]) {
      gh.api['/repositories/950'] = now;
      expect((await get('/api/my/projects/950', bea)).status).toBe(404);
    }
    await age(11 * 60 * 1000);
    gh.api['/users/bea/repos'] = [mine({ name: 'otra' })];
    expect((await get('/api/my/projects', bea)).body).toMatchObject({
      projects: [{ name: 'otra' }],
    });
    gh.api = {};
    expect((await get('/api/my/projects', bea)).body).toMatchObject({
      projects: [{ name: 'tienda' }],
    });
    await age(COPY_MS);
    expect((await get('/api/my/projects', bea)).status).toBe(502);
    // Callar no es decir que no.
    expect((await get('/api/my/projects/950', bea)).status).toBe(502);
    // Y al entrar cualquiera, lo caducado se borra de verdad.
    await person(41, 'ada');
    expect(await copies()).toBe(0);
  });

  it('un aviso de que un repo ya no es público, o no existe, borra la copia', async () => {
    const hidden = { repository: repository(42, { private: true }) };
    for (const action of ['privatized', 'deleted']) {
      await enter(42, 'bea', [mine()]);
      expect(await copies()).toBe(1);
      const vars = { INVITED_GITHUB_IDS: '41,42' };
      await deliver('repository', { ...workflowRun({}, hidden), action }, { vars });
      expect(await copies(), action).toBe(0);
    }
  });

  it('el token se revoca también si algo falla al entrar', async () => {
    gh.granted = { access_token: GITHUB_TOKEN };
    gh.profile = { id: 42, login: 'bea', type: 'User' };
    const DB = {
      prepare: env.DB.prepare.bind(env.DB),
      batch: () => Promise.reject(new Error('sin base')),
    };
    expect((await new Browser({ DB }).signIn()).status).toBe(500);
    expect(gh.calls.some((x) => x.url.includes('/applications/'))).toBe(true);
  });

  it('si GitHub falla se entra igual, y quien no está invitado no deja nada', async () => {
    const bea = await enter(42, 'bea', 500);
    expect((await bea.me()).user?.login).toBe('bea');
    gh.calls = [];
    const eve = await enter(666, 'eve', [repo({ owner: { id: 666, login: 'eve' } })]);
    expect((await eve.me()).user).toBeNull();
    expect(gh.calls.some((x) => x.url.includes('/users/eve/repos'))).toBe(false);
  });

  it('se vuelve al editor solo si se salió de él', async () => {
    const b = await enter(42, 'bea', []);
    const to = async (query: string) => (await b.signIn(query)).headers.get('Location');
    expect(await to('?volver=editar')).toBe('/editar');
    for (const other of ['', '?volver=//evil.test', '?volver=/moderar', '?volver=e']) {
      expect(await to(other), other).toBe('/');
    }
  });
});

describe('los datos de los repos conectados (ADR 0042)', () => {
  const secret = (over: object = {}) =>
    repo({
      id: 960,
      name: 'CANARY-nombre-privado',
      private: true,
      description: 'Gestiona equipos.',
      owner: { id: 42, login: 'bea' },
      ...over,
    });
  const installed = (repos: unknown[], account = 42) => {
    gh.api['/user/installations'] = {
      installations: [{ id: 77, account: { id: account } }],
    };
    gh.api['/user/installations/77/repositories'] = {
      total_count: repos.length,
      repositories: repos,
    };
  };
  type Owned = { repos: { id: number; private: boolean; facts?: object }[] };
  const mine = async (b: Browser) => ((await (await b.go('/api/my/repos')).json()) as Owned).repos;

  it('de uno privado, su descripción y sus lenguajes, sin enlace que lo nombre', async () => {
    installed([secret(), secret({ id: 961, owner: { id: 9, login: 'otra' } }), null]);
    gh.api['/repositories/960/languages'] = { Go: 9000, PLpgSQL: 1000 };
    const bea = await person(42, 'bea');
    const found = await mine(bea);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ id: 960, private: true });
    expect(found[0]!.facts).toEqual({
      about: 'Gestiona equipos.',
      stack: ['Go', 'PLpgSQL'],
      // Ni su web: también suele llevar el nombre.
      links: [],
      rooms: ['backend', 'auth', 'database', 'cicd', 'security', 'kitchen', 'reception'],
    });
    // Nadie más los ve, ni sirven para construir como si fueran públicos.
    expect(await mine(ada)).toEqual([]);
    gh.api = {};
    expect((await bea.go('/api/my/projects/960')).status).toBe(502);
    const calls = gh.calls.filter((x) => x.url.includes('/user/installations'));
    const auth = calls.map((x) => new Headers(x.init.headers).get('Authorization'));
    expect(new Set(auth)).toEqual(new Set([`Bearer ${GITHUB_TOKEN}`]));
  });

  it('sus partes: de uno público, por sus carpetas; de uno privado, sin mirarlas ni nombrarlas (ADR 0048)', async () => {
    const dir = (name: string) => ({ name, type: 'dir', path: `CANARY/${name}` });
    const flows = { workflows: [{ name: 'CodeQL CANARY' }, { name: 'CI CANARY', path: 'CANARY' }] };
    const open = secret({ id: 962, private: false, name: 'abierto' });
    installed([secret(), open]);
    for (const id of [960, 962]) {
      gh.api[`/repositories/${id}/languages`] = { Go: 9000 };
      gh.api[`/repositories/${id}/actions/workflows`] = flows;
      gh.api[`/repositories/${id}/contents/`] = [
        ...['apps', 'docs', 'CANARY-carpeta'].map(dir),
        { name: 'api', type: 'file' },
      ];
      gh.api[`/repositories/${id}/contents/apps`] = [dir('web'), dir('worker')];
    }
    const found = await mine(await person(42, 'bea'));
    const parts = (id: number) =>
      (found.find((r) => r.id === id)?.facts as { parts?: object }).parts;
    expect(parts(962)).toEqual([
      { kind: 'frontend', name: 'Web' },
      { kind: 'backend', name: 'Worker' },
      { kind: 'docs', name: 'Docs' },
      { kind: 'cicd', name: 'CI/CD' },
      { kind: 'security', name: 'Seguridad' },
    ]);
    expect(parts(960)).toBeUndefined();
    expect(gh.calls.filter((c) => /\/960\/(?:contents|actions)/.test(c.url))).toEqual([]);
    // Ni el nombre de los workflows ni las carpetas que no son una parte.
    const told = JSON.stringify(found.map((r) => r.facts));
    expect(told).not.toContain('CANARY');
  });

  it('una respuesta a medias no se da por buena: parecería el proyecto entero', async () => {
    const base = '/repositories/976';
    const dirs = (...names: string[]) => names.map((name) => ({ name, type: 'dir' }));
    gh.api[base] = repo({ id: 976, name: 'a-medias' });
    gh.api[`${base}/languages`] = {};
    gh.api[`${base}/actions/workflows`] = { workflows: [] };
    gh.api[`${base}/contents/`] = dirs('apps', 'docs');
    const read = async () =>
      ((await get('/api/my/projects/976')).body as { parts?: { name: string }[] }).parts;
    // De `apps` no contesta.
    expect(await read()).toBeUndefined();
    gh.api[`${base}/contents/apps`] = dirs('web');
    expect((await read())?.map((p) => p.name)).toEqual(['Web', 'Docs']);
    // Mirado y sin nada que decir no es lo mismo que no saberlo.
    gh.api[`${base}/contents/`] = dirs('cosas');
    expect(await read()).toEqual([]);
  });

  it('las carpetas son de los públicos con actividad más reciente, aunque la lista empiece por otros', async () => {
    const at = (id: number, day: string, over: object = {}) =>
      secret({
        id,
        name: `r${id}`,
        private: false,
        pushed_at: `2026-12-${day}T00:00:00Z`,
        ...over,
      });
    installed([
      at(970, '29', { private: true }),
      at(971, '28', { private: true }),
      at(972, '01'),
      at(973, '02'),
      at(974, '03'),
      at(975, '27'),
    ]);
    for (const id of [970, 971, 972, 973, 974, 975]) {
      gh.api[`/repositories/${id}/contents/`] = [{ name: 'docs', type: 'dir' }];
      gh.api[`/repositories/${id}/actions/workflows`] = { workflows: [] };
    }
    const found = await mine(await person(42, 'bea'));
    const read = found.filter((r) => (r.facts as { parts?: object }).parts).map((r) => r.id);
    expect(read).toEqual([973, 974, 975]);
  });

  it('con muchos repositorios, entrar no pasa de las consultas que deja el plan gratuito', async () => {
    const many = Array.from({ length: 50 }, (_, i) =>
      secret({ id: 1000 + i, name: `r${i}`, private: false }),
    );
    installed(many);
    const nests = ['apps', 'packages', 'services', 'src', 'modules'];
    for (const { id } of many as { id: number }[]) {
      gh.api[`/repositories/${id}/contents/`] = nests.map((name) => ({ name, type: 'dir' }));
    }
    const before = gh.calls.length;
    await person(42, 'bea');
    expect(gh.calls.length - before).toBeGreaterThan(20);
    expect(gh.calls.length - before).toBeLessThanOrEqual(50);
    // Tampoco en el peor caso: que GitHub corte a mitad. La última es la que retira el token (T17).
    const refused = ['languages', 'actions/workflows', ...nests.map((n) => `contents/${n}`)];
    for (const status of [403, 429]) {
      for (const { id } of many as { id: number }[]) {
        for (const what of refused) gh.api[`/repositories/${id}/${what}`] = status;
      }
      gh.calls = [];
      await person(42, 'bea');
      expect(gh.calls.length).toBeLessThanOrEqual(50);
      expect(gh.calls.at(-1)?.init.method).toBe('DELETE');
    }
  });

  it('si cambia de nombre o de visibilidad, lo que se sabía deja de valer', async () => {
    installed([secret({ private: false, name: 'abierto' })]);
    const bea = await person(42, 'bea');
    expect((await mine(bea))[0]?.facts).toMatchObject({
      links: [{ kind: 'code' }, { kind: 'site' }],
    });
    const now = repository(42, { id: 960, name: 'abierto', private: true });
    const vars = { INVITED_GITHUB_IDS: '41,42' };
    const privatized = { ...workflowRun({}, { repository: now }), action: 'privatized' };
    await deliver('repository', privatized, { vars });
    expect(await mine(bea)).toEqual([{ id: 960, name: 'abierto', private: true }]);
  });

  it('la instalación de otra cuenta no cuenta, y dar permiso acaba en el aviso solo si sale bien', async () => {
    await env.DB.prepare('DELETE FROM github_repos').run();
    installed([secret()], 9);
    const bea = await person(42, 'bea');
    expect(await mine(bea)).toEqual([]);
    const to = async () => (await bea.signIn('?volver=conectado')).headers.get('Location');
    expect(await to()).toBe('/editar?conectado=1');
    gh.granted = { error: 'bad' };
    expect(await to()).toBe('/?entrar=error');
  });

  it('lo que ya no está conectado se borra al entrar, pero no si GitHub calla o la lista es parcial', async () => {
    const two = [secret(), secret({ id: 961 })];
    installed(two);
    const ids = async (b: Browser) => (await mine(b)).map((r) => r.id).sort();
    expect(await ids(await person(42, 'bea'))).toEqual([960, 961]);
    gh.api = {};
    expect(await ids(await person(42, 'bea'))).toEqual([960, 961]);
    installed([secret()]);
    Object.assign(gh.api['/user/installations/77/repositories'] as object, { total_count: 80 });
    expect(await ids(await person(42, 'bea'))).toEqual([960, 961]);
    installed([secret()]);
    expect(await ids(await person(42, 'bea'))).toEqual([960]);
    gh.api['/user/installations'] = { installations: [] };
    // Recién dado el permiso puede no salir aún: no se borra nada.
    const bea = await person(41, 'ada');
    gh.profile = { id: 42, login: 'bea', type: 'User' };
    await bea.signIn('?volver=conectado');
    expect(await ids(bea)).toEqual([960]);
    expect(await ids(await person(42, 'bea'))).toEqual([]);
  });
});
