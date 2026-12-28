import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { crewMember, MAX_CREW_KEYS } from '@myzum/shared';
import type { CrewKey, LiveState } from '@myzum/shared';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { randomToken, sha256Hex } from '../src/auth/tokens.ts';
import { pageIdBySlug } from '../src/db/index.ts';
import { DAILY_BEATS } from '../src/page/crew.ts';
import { pageStub } from '../src/page/page-stub.ts';
import { BASE, Browser, ours, person } from './browser.ts';
import { following } from './github.ts';

let ada: Browser;
let bea: Browser;
const staffed = (slug: string, project: object = {}) =>
  following(slug, {
    project: {
      sources: [],
      rooms: [{ id: 'back', kind: 'backend', name: { es: 'Taller' } }],
      agents: [
        { id: 'dev', role: 'backend', name: 'Dev', room: 'back', crew: 'desarrollador' },
        { id: 'dos', role: 'backend', name: 'Dos', room: 'back', crew: 'desarrollador' },
        { id: 'nadie', role: 'data', name: 'Nadie', room: 'back' },
      ],
      ...project,
    },
  });
const save = async (b: Browser, config: unknown, revision: number) =>
  (
    await b.go('/api/my/page', {
      method: 'PUT',
      headers: { ...(await ours(b)), 'If-Match': `"${revision}"` },
      body: JSON.stringify(config),
    })
  ).status;
const connect = async (b: Browser, key: string, projectId = 'tienda') =>
  b.go('/api/my/crew', {
    method: 'POST',
    headers: await ours(b),
    body: JSON.stringify({ projectId, hash: await sha256Hex(key) }),
  });
const beat = (over: object = {}) => ({
  page: 'ciudad-ada',
  post: 'desarrollador',
  run: 'encargo-0001',
  doing: 'writing',
  state: 'working',
  ...over,
});
const tell = (key: string, body: unknown, vars: object = {}) =>
  new Browser(vars).go('/api/equipo', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });
const codeOf = async (b: Browser, mode: string) => {
  const res = await b.go('/api/my/invites', {
    method: 'POST',
    headers: await ours(b),
    body: JSON.stringify({ label: 'x', mode, days: 1 }),
  });
  return ((await res.json()) as { code: string }).code;
};
const look = async (slug: string, code: string) => {
  const res = await new Browser().go(`/api/p/${slug}/live`, {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
  return (await res.json()) as LiveState;
};

const revision = async () =>
  ((await (await ada.go('/api/my/page')).json()) as { revision: number }).revision;

let key: string;
let full: string;
beforeAll(async () => {
  ada = await person(41, 'ada');
  bea = await person(42, 'bea');
  expect(await save(ada, staffed('ciudad-ada'), 0)).toBe(200);
  expect(await save(bea, staffed('ciudad-bea'), 0)).toBe(200);
  key = randomToken();
  expect((await connect(ada, key)).status).toBe(201);
  full = await codeOf(ada, 'full');
});

describe('el equipo de agentes en directo (ADR 0045)', () => {
  it('quien tiene un código con detalle ve qué hace cada uno; los demás, nada', async () => {
    expect((await tell(key, beat({ title: 'Arreglar el pago' }))).status).toBe(204);
    const { crew } = await look('ciudad-ada', full);
    expect(crew).toHaveLength(1);
    expect(crew![0]).toMatchObject({
      projectId: 'tienda',
      agent: 'dev',
      doing: 'writing',
      state: 'working',
      title: 'Arreglar el pago',
    });
    expect(crewMember.safeParse(crew![0]).success).toBe(true);
    // Ni el encargo ni el puesto salen de la página.
    expect(JSON.stringify(crew)).not.toMatch(/encargo-0001|desarrollador/);
    const safe = await look('ciudad-ada', await codeOf(ada, 'safe'));
    expect(safe.crew).toBeUndefined();
    const open = await (await new Browser().go('/api/p/ciudad-ada')).text();
    expect(open).not.toMatch(/crew|desarrollador|Arreglar/);
    expect((await look('ciudad-bea', await codeOf(bea, 'full'))).crew).toEqual([]);
  });

  it('llega al momento a quien mira, y solo en el modo completo', async () => {
    const watch = async (code: string) => {
      const res = await new Browser().go('/api/p/ciudad-ada/live', {
        headers: {
          Upgrade: 'websocket',
          Origin: BASE,
          'Sec-WebSocket-Protocol': `myzum.v1, ${code}`,
        },
      });
      const got: string[] = [];
      res.webSocket!.accept();
      res.webSocket!.addEventListener('message', (e) => void got.push(String(e.data)));
      return got;
    };
    const [detailed, brief] = [await watch(full), await watch(await codeOf(ada, 'safe'))];
    await tell(key, beat({ doing: 'running' }));
    await vi.waitFor(() => expect(detailed.join()).toContain('"doing":"running"'));
    expect(detailed.join()).toContain('"type":"crew"');
    expect(brief.join()).not.toContain('crew');
  });

  it('dos encargos del mismo puesto, dos personajes; y al acabar se queda libre', async () => {
    await tell(key, beat({ run: 'encargo-0002', doing: 'reading' }));
    const seen = async () => (await look('ciudad-ada', full)).crew!.map((m) => [m.agent, m.state]);
    expect(await seen()).toEqual([
      ['dev', 'working'],
      ['dos', 'working'],
    ]);
    await tell(key, beat({ state: 'done' }));
    await tell(key, beat({ run: 'encargo-0003' }));
    expect(new Map((await seen()) as [string, string][])).toEqual(
      new Map([
        ['dos', 'working'],
        ['dev', 'working'],
      ]),
    );
    expect((await tell(key, beat({ post: 'qa' }))).status).toBe(409);
  });

  it('un campo de más se rechaza: nada de órdenes, código ni archivos', async () => {
    for (const bad of [
      { ...beat(), command: 'CANARY' },
      { ...beat(), file: 'CANARY.ts' },
      beat({ doing: 'CANARY' }),
      beat({ state: 'CANARY' }),
      beat({ title: 'x'.repeat(61) }),
      beat({ title: 'a\u202Eb' }),
      beat({ run: 'corto' }),
      beat({ post: '../x' }),
      null,
      'hola',
    ]) {
      const res = await tell(key, bad);
      expect(res.status, JSON.stringify(bad)).toBe(400);
      expect(await res.text()).not.toContain('CANARY');
    }
    expect((await tell(key, beat({ title: 'x'.repeat(2000) }))).status).toBe(413);
  });

  it('sin una llave que valga no se cuenta nada', async () => {
    for (const wrong of [randomToken(), 'corta', '', `${key}x`, await sha256Hex(key)]) {
      expect((await tell(wrong, beat())).status, wrong).toBe(403);
    }
    // Si se retira la invitación a su dueña, su equipo también calla.
    expect((await tell(key, beat(), { INVITED_GITHUB_IDS: '42' })).status).toBe(403);
    // La llave es de un edificio: en otro que no existe no hay a quién poner.
    const lost = randomToken();
    await connect(ada, lost, 'otro');
    expect((await tell(lost, beat())).status).toBe(409);
  });

  it('cada cual gestiona las suyas, y anular una la deja muda', async () => {
    const keysOf = async (b: Browser) =>
      ((await (await b.go('/api/my/crew')).json()) as { keys: CrewKey[] }).keys;
    const text = await (await ada.go('/api/my/crew')).text();
    expect(text).not.toContain(await sha256Hex(key));
    expect(await keysOf(bea)).toEqual([]);
    // La misma huella no se puede registrar en otra página.
    expect((await connect(bea, key)).status).toBe(409);
    const extra = randomToken();
    const { key: made } = (await (await connect(ada, extra)).json()) as { key: CrewKey };
    const drop = async (b: Browser) =>
      (await b.go(`/api/my/crew/${made.id}`, { method: 'DELETE', headers: await ours(b) })).status;
    expect(await drop(bea)).toBe(404);
    expect((await tell(extra, beat())).status).toBe(204);
    expect(await drop(ada)).toBe(204);
    expect((await tell(extra, beat())).status).toBe(403);
    for (let i = (await keysOf(ada)).length; i < MAX_CREW_KEYS; i++) {
      expect((await connect(ada, randomToken())).status).toBe(201);
    }
    expect((await connect(ada, randomToken())).status).toBe(409);
    // Desde otra web, no; sin entrar, tampoco.
    const body = JSON.stringify({ projectId: 'tienda', hash: 'a'.repeat(64) });
    expect((await bea.go('/api/my/crew', { method: 'POST', body })).status).toBe(403);
    expect((await new Browser().go('/api/my/crew')).status).toBe(401);
  });

  it('en un edificio simulado o en calma tampoco sale el equipo (ADR 0046)', async () => {
    await tell(key, beat());
    for (const shows of ['sim', 'calm']) {
      const quiet = staffed('ciudad-ada', { shows });
      expect(await save(ada, quiet, await revision())).toBe(200);
      expect((await look('ciudad-ada', full)).crew).toEqual([]);
      expect((await tell(key, beat())).status).toBe(409);
    }
    expect(await save(ada, staffed('ciudad-ada'), await revision())).toBe(200);
    // Al volver a lo real no reaparece lo que se contó antes.
    expect((await look('ciudad-ada', full)).crew).toEqual([]);
    expect((await tell(key, beat())).status).toBe(204);
  });

  it('una huella copiada en otra página no recibe los avisos', async () => {
    const copied = randomToken();
    expect((await connect(bea, copied)).status).toBe(201);
    // El equipo de Ada sigue diciendo que va a la ciudad de Ada.
    expect((await tell(copied, beat())).status).toBe(403);
    expect((await look('ciudad-bea', await codeOf(bea, 'full'))).crew).toEqual([]);
    expect((await tell(copied, beat({ page: 'ciudad-bea' }))).status).toBe(204);
  });

  it('quitar el edificio o la llave se lleva lo que contó', async () => {
    const own = async () =>
      ((await (await bea.go('/api/my/crew')).json()) as { keys: CrewKey[] }).keys;
    const [mine] = await own();
    const code = await codeOf(bea, 'full');
    expect((await look('ciudad-bea', code)).crew).toHaveLength(1);
    const headers = await ours(bea);
    await bea.go(`/api/my/crew/${mine!.id}`, { method: 'DELETE', headers });
    expect((await look('ciudad-bea', code)).crew).toEqual([]);
    await connect(bea, randomToken(), 'otro');
    await connect(bea, randomToken());
    expect(await save(bea, staffed('ciudad-bea'), 1)).toBe(200);
    expect((await own()).map((k) => k.projectId)).toEqual(['tienda']);
  });

  it('a los diez minutos se borra también del disco, y lo guardado de más no sale', async () => {
    const id = (await pageIdBySlug(env.DB, 'ciudad-bea'))!;
    const stub = pageStub(env, id);
    const team = randomToken();
    await connect(bea, team);
    await tell(team, beat({ page: 'ciudad-bea', title: 'Un encargo' }));
    // El título llega al empezar y dura lo que el encargo.
    await tell(team, beat({ page: 'ciudad-bea' }));
    const patch = (how: (m: Record<string, unknown>) => void) =>
      runInDurableObject(stub, (_, state) => {
        const kept = state.storage.kv.get('crew') as { now: Record<string, unknown>[] };
        kept.now.forEach(how);
        state.storage.kv.put('crew', kept);
      });
    await patch((m) => (m['secreto'] = 'CANARY'));
    const { crew } = await look('ciudad-bea', await codeOf(bea, 'full'));
    expect(crew).toMatchObject([{ title: 'Un encargo' }]);
    expect(JSON.stringify(crew)).not.toMatch(/CANARY|secreto/);
    await patch((m) => (m['at'] = Date.now() - 11 * 60 * 1000));
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    const left = await runInDurableObject(stub, (_, state) => state.storage.kv.get('crew'));
    expect(left).toMatchObject({ now: [] });
  });

  it('caduca solo, tiene tope al día y no se ve si el edificio se oculta', async () => {
    const id = (await pageIdBySlug(env.DB, 'ciudad-ada'))!;
    const patch = (how: (kept: { count: number; now: { at: number }[] }) => void) =>
      runInDurableObject(pageStub(env, id), (_, state) => {
        const kept = state.storage.kv.get('crew') as Parameters<typeof how>[0];
        how(kept);
        state.storage.kv.put('crew', kept);
      });
    await patch((k) => k.now.forEach((m) => (m.at -= 11 * 60 * 1000)));
    expect((await look('ciudad-ada', full)).crew).toEqual([]);
    await patch((k) => (k.count = DAILY_BEATS));
    await tell(key, beat());
    expect((await look('ciudad-ada', full)).crew).toEqual([]);
    await patch((k) => (k.count = 0));
    await tell(key, beat());
    expect((await look('ciudad-ada', full)).crew).toHaveLength(1);
    expect(await save(ada, staffed('ciudad-ada', { visibility: 'hidden' }), await revision())).toBe(
      200,
    );
    expect((await look('ciudad-ada', full)).crew).toEqual([]);
    expect((await tell(key, beat())).status).toBe(409);
  });
});
