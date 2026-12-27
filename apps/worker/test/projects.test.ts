import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Browser, gh, person, SECRET } from './browser.ts';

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
    // Si no reconoce las claves, se pregunta como cualquiera: son datos públicos.
    gh.calls = [];
    gh.api['/users/ada/repos'] = 401;
    expect((await get('/api/my/projects')).status).toBe(502);
    const auth = gh.calls.map((x) => new Headers(x.init.headers).has('Authorization'));
    expect(auth).toEqual([true, false]);
  });
});
