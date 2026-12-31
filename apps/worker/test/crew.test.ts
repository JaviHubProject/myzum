import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { crewMember, MAX_CREW_KEYS } from '@myzum/shared';
import type { CrewKey, LiveState, WaitingPlan } from '@myzum/shared';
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
const ask = async (b: Browser, projectId = 'tienda', ai = 'codex') => {
  const res = await b.go('/api/my/crew/codes', {
    method: 'POST',
    headers: await ours(b),
    body: JSON.stringify({ projectId, ai }),
  });
  expect(res.status).toBe(201);
  return ((await res.json()) as { code: string }).code;
};
const link = (code: string, hash: string, vars: object = {}) =>
  new Browser(vars).go('/api/equipo/enlazar', {
    method: 'POST',
    body: JSON.stringify({ code, hash }),
  });
/** Lo que hace el script en el equipo de quien trabaja: gasta el código con la huella de su llave. */
const connect = async (b: Browser, key: string, projectId = 'tienda') =>
  link(await ask(b, projectId), await sha256Hex(key));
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
    expect((await connect(ada, extra)).status).toBe(201);
    const made = (await keysOf(ada))[0]!;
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
    const body = JSON.stringify({ projectId: 'tienda', ai: 'codex' });
    expect((await bea.go('/api/my/crew/codes', { method: 'POST', body })).status).toBe(403);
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

describe('conectar una IA y que proponga la oficina (ADR 0052)', () => {
  const PLAN = {
    about: { es: 'Una tienda.' },
    rooms: [{ kind: 'backend', es: 'Almacén' }],
    team: [{ id: 'jefe', name: 'Jefa', room: 'Almacén' }],
  };
  const crewOf = async (b: Browser) =>
    (await (await b.go('/api/my/crew')).json()) as { keys: CrewKey[]; plans: WaitingPlan[] };
  const propose = (key: string, body: unknown, vars: object = {}) =>
    new Browser(vars).go('/api/equipo/oficina', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
  let owner: Browser;
  let team: string;
  beforeAll(async () => {
    owner = await person(42, 'bea');
    const { keys } = await crewOf(owner);
    const headers = await ours(owner);
    for (const { id } of keys) await owner.go(`/api/my/crew/${id}`, { method: 'DELETE', headers });
    team = randomToken();
  });

  it('un código vale una vez, para un edificio, y dice qué IA es', async () => {
    const hash = await sha256Hex(team);
    const old = await ask(owner);
    const code = await ask(owner, 'tienda', 'gemini');
    // El segundo sustituye al primero.
    expect((await link(old, hash)).status).toBe(403);
    const res = await link(code, hash);
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ page: 'ciudad-bea', ai: 'gemini' });
    expect((await link(code, await sha256Hex(randomToken()))).status).toBe(403);
    expect((await crewOf(owner)).keys).toMatchObject([{ projectId: 'tienda', ai: 'gemini' }]);
    expect((await tell(team, beat({ page: 'ciudad-bea' }))).status).toBe(204);
  });

  it('en la base no está el código, y caducado, inventado o de quien ya no puede no vale', async () => {
    const hash = await sha256Hex(randomToken());
    const code = await ask(owner);
    const kept = await env.DB.prepare('SELECT * FROM crew_codes').all();
    expect(kept.results).toHaveLength(1);
    expect(JSON.stringify(kept.results)).not.toContain(code);
    for (const bad of [randomToken(), 'corto', '', await sha256Hex(code)]) {
      expect((await link(bad, hash)).status, bad).toBe(403);
    }
    expect((await link(code, 'no es una huella')).status).toBe(403);
    await env.DB.prepare('UPDATE crew_codes SET expires_at = ?').bind(Date.now()).run();
    expect((await link(code, hash)).status).toBe(403);
    expect((await link(await ask(owner), hash, { INVITED_GITHUB_IDS: '41' })).status).toBe(403);
    expect((await crewOf(owner)).keys).toHaveLength(1);
  });

  it('dos a la vez con el mismo código: solo entra uno', async () => {
    const code = await ask(owner);
    const hashes = await Promise.all([1, 2, 3, 4].map(() => sha256Hex(randomToken())));
    const all = await Promise.all(hashes.map((h) => link(code, h)));
    expect(all.map((r) => r.status).sort()).toEqual([201, 403, 403, 403]);
  });

  it('su propuesta espera a su dueña, y a nadie más', async () => {
    const body = { page: 'ciudad-bea', plan: { ...PLAN, extra: 'CANARY' } };
    expect((await propose(team, body)).status).toBe(204);
    const { plans } = await crewOf(owner);
    expect(plans).toEqual([{ projectId: 'tienda', plan: PLAN }]);
    expect((await crewOf(ada)).plans).toEqual([]);
    // No cambia nada de lo publicado.
    expect(await (await new Browser().go('/api/p/ciudad-bea')).text()).not.toContain('Almacén');
    // Pedir otra se lleva la que había sin ver, y anular la llave, también.
    await ask(owner);
    expect((await crewOf(owner)).plans).toEqual([]);
    const lent = randomToken();
    await connect(owner, lent);
    expect((await propose(lent, body)).status).toBe(204);
    const [last] = (await crewOf(owner)).keys;
    const headers = await ours(owner);
    await owner.go(`/api/my/crew/${last!.id}`, { method: 'DELETE', headers });
    expect((await crewOf(owner)).plans).toEqual([]);
    expect((await propose(team, body)).status).toBe(204);
    // La siguiente la sustituye.
    const other = { rooms: [{ kind: 'docs', es: 'Guías' }] };
    expect((await propose(team, { page: 'ciudad-bea', plan: other })).status).toBe(204);
    expect((await crewOf(owner)).plans).toEqual([{ projectId: 'tienda', plan: other }]);
    const drop = async (b: Browser) =>
      b.go('/api/my/crew/plans/tienda', { method: 'DELETE', headers: await ours(b) });
    await drop(ada);
    expect((await crewOf(owner)).plans).toHaveLength(1);
    await drop(owner);
    expect((await crewOf(owner)).plans).toEqual([]);
  });

  it('dice dónde está el fallo, nunca lo que traía, y sin llave no se escucha', async () => {
    const bad = {
      rooms: [
        { kind: 'CANARY', es: 'x' },
        { kind: 'docs', es: 'CANARY'.repeat(9) },
      ],
    };
    const res = await propose(team, { page: 'ciudad-bea', plan: bad });
    expect(res.status).toBe(400);
    const said = await res.text();
    expect(JSON.parse(said)).toEqual({
      error: 'invalid',
      where: ['plan.rooms.0.kind', 'plan.rooms.1.es'],
    });
    expect(said).not.toContain('CANARY');
    const good = { page: 'ciudad-bea', plan: PLAN };
    const common = { rooms: [{ kind: 'kitchen', es: 'Comedor' }] };
    expect((await propose(team, { page: 'ciudad-bea', plan: common })).status).toBe(400);
    const busy = { LIMIT_RARE: { limit: () => Promise.resolve({ success: false }) } };
    expect((await propose(team, good, busy)).status).toBe(429);
    expect((await propose(randomToken(), good)).status).toBe(403);
    expect((await propose(team, { ...good, page: 'ciudad-ada' })).status).toBe(403);
    expect((await propose(team, good, { INVITED_GITHUB_IDS: '41' })).status).toBe(403);
    expect((await propose(team, { ...good, more: 'x'.repeat(17_000) })).status).toBe(413);
    expect((await crewOf(owner)).plans).toEqual([]);
  });

  it('quitar el edificio se lleva su código y su propuesta', async () => {
    const gone = randomToken();
    expect((await connect(owner, gone, 'otro')).status).toBe(201);
    expect((await propose(gone, { page: 'ciudad-bea', plan: PLAN })).status).toBe(204);
    const code = await ask(owner, 'otro');
    expect(await save(owner, staffed('ciudad-bea'), 2)).toBe(200);
    expect((await crewOf(owner)).plans).toEqual([]);
    expect((await link(code, await sha256Hex(randomToken()))).status).toBe(403);
    expect((await propose(gone, { page: 'ciudad-bea', plan: PLAN })).status).toBe(403);
  });
});
