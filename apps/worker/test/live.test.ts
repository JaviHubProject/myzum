import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import type { Invite, LiveState } from '@myzum/shared';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { pageIdBySlug } from '../src/db/index.ts';
import { MAX_SOCKETS_PER_INVITE } from '../src/page/live.ts';
import { pageStub } from '../src/page/page-stub.ts';
import { BASE, Browser, ours, person } from './browser.ts';
import { ALL, codeAlert, deliver, following, workflowRun } from './github.ts';

let ada: Browser;
let bea: Browser;
const revisions = new Map<Browser, number>();
const save = async (b: Browser, config: unknown) => {
  const res = await b.go('/api/my/page', {
    method: 'PUT',
    headers: { ...(await ours(b)), 'If-Match': `"${revisions.get(b) ?? 0}"` },
    body: JSON.stringify(config),
  });
  expect(res.status).toBe(200);
  revisions.set(b, ((await res.json()) as { revision: number }).revision);
};
const stubOf = async (slug: string) => {
  const id = await pageIdBySlug(env.DB, slug);
  if (!id) throw new Error(`falta ${slug}`);
  return pageStub(env, id);
};
type Created = { invite: Invite; code: string };
const post = async (b: Browser, body: unknown) =>
  b.go('/api/my/invites', {
    method: 'POST',
    headers: await ours(b),
    body: JSON.stringify(body),
  });
const invite = async (b: Browser, mode = 'full', days = 7) => {
  const res = await post(b, { label: 'Marta, de RR. HH.', mode, days });
  expect(res.status).toBe(201);
  return (await res.json()) as Created;
};
const invitesOf = async (b: Browser) =>
  ((await (await b.go('/api/my/invites')).json()) as { invites: Invite[] }).invites;
const revoke = async (b: Browser, id: string) =>
  (await b.go(`/api/my/invites/${id}`, { method: 'DELETE', headers: await ours(b) })).status;
const ask = (slug: string, body: unknown) =>
  new Browser().go(`/api/p/${slug}/live`, { method: 'POST', body: JSON.stringify(body) });

/** Alguien mirando en directo. */
class Guest {
  readonly got: Record<string, unknown>[] = [];
  closed: number | null = null;
  readonly #ws: WebSocket;
  constructor(ws: WebSocket) {
    this.#ws = ws;
    ws.accept();
    ws.addEventListener('message', (e) => {
      this.got.push(
        e.data === 'pong'
          ? { type: 'pong' }
          : (JSON.parse(e.data as string) as (typeof this.got)[0]),
      );
    });
    ws.addEventListener('close', (e) => {
      this.closed = e.code;
    });
  }
  say = (text: string) => this.#ws.send(text);
  events = () => this.got.filter((m) => m['type'] === 'event').map((m) => m['event']);
}
const pause = () => new Promise((r) => setTimeout(r, 30));
/**
 * Deja llegar lo que esté en camino. Con `done`, espera a eso, tarde lo que tarde un equipo cargado, y
 * un momento más, por si llega algo que no debería.
 */
const settle = async (done: () => boolean = () => true) => {
  for (let i = 0; i < 100 && !done(); i++) await pause();
  await pause();
};
const knock = (slug: string, code: string, headers: Record<string, string> = {}) =>
  new Browser().go(`/api/p/${slug}/live`, {
    headers: {
      Upgrade: 'websocket',
      Origin: BASE,
      'Sec-WebSocket-Protocol': `myzum.v1, ${code}`,
      ...headers,
    },
  });
const watch = async (slug: string, code: string): Promise<Guest> => {
  const res = await knock(slug, code);
  expect(res.status).toBe(101);
  // Al navegador se le devuelve el protocolo, nunca el código.
  expect(res.headers.get('Sec-WebSocket-Protocol')).toBe('myzum.v1');
  const guest = new Guest(res.webSocket!);
  await settle();
  return guest;
};

/** Todas las conexiones que admite un código. Se guardan: sin nadie que las tenga, se cierran. */
const kept: WebSocket[] = [];
const crowd = async (code: string) => {
  for (let i = 0; i < MAX_SOCKETS_PER_INVITE; i++) {
    const res = await knock('ciudad-ada', code);
    expect(res.status).toBe(101);
    res.webSocket!.accept();
    kept.push(res.webSocket!);
  }
};

beforeAll(async () => {
  ada = await person(41, 'ada');
  bea = await person(42, 'bea');
});
beforeEach(async () => {
  await save(ada, following('ciudad-ada', { display: ALL }));
  await save(bea, following('ciudad-bea', { display: ALL }));
  for (const slug of ['ciudad-ada', 'ciudad-bea']) {
    await runInDurableObject(await stubOf(slug), async (_, state) => {
      state.storage.sql.exec('DROP TABLE IF EXISTS history');
      state.storage.sql.exec('DROP TABLE IF EXISTS invites');
      state.storage.kv.delete('safe-sent');
      await state.storage.deleteAlarm();
      for (const ws of state.getWebSockets()) ws.close();
    });
  }
});
afterEach(() => void vi.useRealTimers());

describe('los códigos', () => {
  it('el código sale una vez; lo guardado no permite reconstruirlo (ADR 0004)', async () => {
    const { invite: made, code } = await invite(ada);
    expect(code).toMatch(/^[\w-]{43}$/);
    expect(made).toMatchObject({ label: 'Marta, de RR. HH.', mode: 'full' });
    expect(made.expiresAt - made.createdAt).toBe(7 * 86_400_000);
    expect(JSON.stringify(await invitesOf(ada))).not.toContain(code);
    const rows = await runInDurableObject(await stubOf('ciudad-ada'), (_, state) =>
      JSON.stringify(state.storage.sql.exec('SELECT * FROM invites').toArray()),
    );
    expect(rows).not.toContain(code);
    expect(rows).toMatch(/"hash":"[0-9a-f]{64}"/);
  });

  it('solo los maneja su dueña, desde nuestra web (T2)', async () => {
    const { invite: made, code } = await invite(ada);
    expect(await invitesOf(bea)).toEqual([]);
    expect(await revoke(bea, made.id)).toBe(404);
    expect((await ask('ciudad-ada', { code })).status).toBe(200);
    const anon = new Browser();
    expect((await anon.go('/api/my/invites')).status).toBe(401);
    expect((await anon.go('/api/my/invites', { method: 'POST' })).status).toBe(401);
    for (const [method, path] of [
      ['POST', ''],
      ['DELETE', `/${made.id}`],
    ]) {
      expect((await ada.go(`/api/my/invites${path}`, { method: method! })).status).toBe(403);
    }
    expect(await invitesOf(ada)).toHaveLength(1);
  });

  it('caducidad obligatoria, modos con datos reales y un máximo por página', async () => {
    for (const bad of [
      null,
      { label: 'x', mode: 'full' },
      { label: 'x', mode: 'full', days: 3650 },
      { label: 'x', mode: 'sim', days: 7 },
      { label: '', mode: 'full', days: 7 },
      { label: 'x', mode: 'full', days: 7, id: 'a'.repeat(32) },
    ]) {
      expect((await post(ada, bad)).status, JSON.stringify(bad)).toBe(400);
    }
    for (let i = 0; i < 20; i++) await invite(ada);
    const res = await post(ada, { label: 'x', mode: 'full', days: 7 });
    expect([res.status, await res.json()]).toEqual([409, { error: 'too_many' }]);
  });
});

describe('preguntar con un código', () => {
  it('sin él, con otro, caducado, anulado o de otra página: la misma respuesta', async () => {
    const { invite: made, code } = await invite(ada);
    const other = await invite(bea);
    const refused = async (body: unknown) => {
      const res = await ask('ciudad-ada', body);
      expect([res.status, await res.json()]).toEqual([403, { error: 'forbidden' }]);
    };
    for (const body of [null, {}, { code: '' }, { code: 'x'.repeat(43) }, { code: other.code }]) {
      await refused(body);
    }
    vi.useFakeTimers({ now: made.expiresAt, toFake: ['Date'] });
    await refused({ code });
    vi.useRealTimers();
    expect((await ask('ciudad-ada', { code })).status).toBe(200);
    expect(await revoke(ada, made.id)).toBe(204);
    await refused({ code });
    expect((await ask('no-existe', { code })).status).toBe(404);
  });

  it('cuenta cómo está todo, con lo que deja ver su modo', async () => {
    await deliver('workflow_run', workflowRun());
    await deliver('code_scanning_alert', codeAlert());
    const see = async (mode: string) => {
      const res = await ask('ciudad-ada', { code: (await invite(ada, mode)).code });
      expect(res.headers.get('Cache-Control')).toBe('no-store');
      return ((await res.json()) as LiveState).now;
    };
    expect(await see('full')).toMatchObject({
      mode: 'full',
      events: [{ kind: 'ci.run', ref: 'rama-secreta' }, { kind: 'security.alert' }],
    });
    // El seguro aún no puede: su hora no ha llegado.
    expect(await see('safe')).toEqual({ mode: 'safe', events: [] });
  });

  it('la página pública no lleva nada real ni dice si hay códigos', async () => {
    const seen = async () => (await new Browser().go('/api/p/ciudad-ada')).text();
    const before = await seen();
    expect(JSON.parse(before)).toMatchObject({ mode: 'sim', live: true });
    await invite(ada);
    await deliver('workflow_run', workflowRun());
    expect(await seen()).toBe(before);
  });
});

describe('el directo', () => {
  it('un build llega en el momento a quien tiene código, con su modo', async () => {
    const full = await watch('ciudad-ada', (await invite(ada)).code);
    const safe = await watch('ciudad-ada', (await invite(ada, 'safe')).code);
    const other = await watch('ciudad-bea', (await invite(bea)).code);
    expect(full.got).toEqual([
      { type: 'hello', protocol: 1, mode: 'full', receptionEnabled: false },
    ]);
    await deliver('workflow_run', workflowRun());
    await deliver('code_scanning_alert', codeAlert());
    await settle(() => full.events().length === 2);
    expect(full.events()).toMatchObject([
      { kind: 'ci.run', status: 'success', message: 'fix: mensaje privado' },
      { kind: 'security.alert', severity: 'high' },
    ]);
    expect(JSON.stringify(full.got)).not.toContain('CANARY');
    expect(safe.events()).toEqual([]);
    // Lo de Ada no llega a casa de Bea (T1).
    expect(other.events()).toEqual([]);

    // Al modo seguro le toca más tarde, todo junto y sin nada de seguridad (T10).
    vi.useFakeTimers({ now: Date.now() + 330_000, toFake: ['Date'] });
    expect(await runDurableObjectAlarm(await stubOf('ciudad-ada'))).toBe(true);
    vi.useRealTimers();
    await settle(() => safe.events().length > 0);
    expect(safe.events()).toEqual([
      {
        mode: 'safe',
        projectId: 'tienda',
        action: 'building',
        outcome: 'ok',
        at: expect.any(Number) as number,
      },
    ]);
    expect((safe.events()[0] as { at: number }).at % 3_600_000).toBe(0);
    expect(full.events()).toHaveLength(2);
  });

  it('lo real de un edificio simulado o en calma no sale para nadie, y se olvida (ADR 0046)', async () => {
    for (const shows of ['sim', 'calm']) {
      await save(ada, following('ciudad-ada', { display: ALL }));
      await deliver('workflow_run', workflowRun());
      const quiet = following('ciudad-ada', { display: ALL, project: { shows } });
      await save(ada, quiet);
      const [full, safe] = [(await invite(ada)).code, (await invite(ada, 'safe')).code];
      const guests = [await watch('ciudad-ada', full), await watch('ciudad-ada', safe)];
      await deliver('workflow_run', workflowRun());
      await deliver('code_scanning_alert', codeAlert());
      await settle();
      for (const guest of guests) expect(guest.events(), shows).toEqual([]);
      // Al volver a lo real se empieza de cero.
      await save(ada, following('ciudad-ada', { display: ALL, project: { shows: 'real' } }));
      expect((await watch('ciudad-ada', full)).events()).toEqual([]);
      await deliver('workflow_run', workflowRun());
      expect((await watch('ciudad-ada', full)).events()).toHaveLength(1);
      const page = await (await new Browser().go('/api/p/ciudad-ada')).json();
      expect(page).toMatchObject({ projects: [{ shows: 'real' }] });
    }
  });

  it('quien entra tarde ve cómo está todo', async () => {
    await deliver('workflow_run', workflowRun());
    const guest = await watch('ciudad-ada', (await invite(ada)).code);
    expect(guest.events()).toMatchObject([{ kind: 'ci.run' }]);
  });

  it('anular un código corta en el momento a quien mira con él, y solo a esos', async () => {
    const [one, two] = [await invite(ada), await invite(ada)];
    const [out, stays] = [await watch('ciudad-ada', one.code), await watch('ciudad-ada', two.code)];
    await revoke(ada, one.invite.id);
    await deliver('workflow_run', workflowRun());
    await settle(() => out.closed !== null && stays.events().length > 0);
    expect([out.closed, out.events()]).toEqual([4401, []]);
    expect([stays.closed, stays.events().length]).toEqual([null, 1]);
    expect((await knock('ciudad-ada', one.code)).status).toBe(403);
  });

  it('un código caducado no recibe nada, y ni su cierre dice que ha pasado algo (T10)', async () => {
    for (const mode of ['full', 'safe']) {
      const { invite: made, code } = await invite(ada, mode, 1);
      const guest = await watch('ciudad-ada', code);
      vi.useFakeTimers({ now: made.expiresAt, toFake: ['Date'] });
      await deliver('workflow_run', workflowRun({ updated_at: new Date().toISOString() }));
      await settle();
      expect([guest.closed, guest.events()], mode).toEqual([null, []]);
      // Se le cierra cuando toca al resto, o cuando alguien necesita el sitio.
      await runDurableObjectAlarm(await stubOf('ciudad-ada'));
      vi.useRealTimers();
      await settle(() => guest.closed !== null);
      expect([guest.closed, guest.events()], mode).toEqual([4401, []]);
    }
  });

  it('las conexiones caducadas no ocupan el sitio de quien sí tiene código', async () => {
    const old = [
      await invite(ada, 'full', 1),
      await invite(ada, 'full', 1),
      await invite(ada, 'full', 1),
    ];
    for (const { code } of old) {
      await crowd(code);
    }
    const { code } = await invite(ada, 'full', 7);
    expect((await knock('ciudad-ada', code)).status).toBe(429);
    vi.useFakeTimers({ now: old[2]!.invite.expiresAt, toFake: ['Date'] });
    expect((await knock('ciudad-ada', code)).status).toBe(101);
  });

  it('el retraso del modo seguro nunca baja del mínimo, aunque haya otra alarma a punto', async () => {
    const stub = await stubOf('ciudad-ada');
    await runInDurableObject(stub, (_, state) => state.storage.setAlarm(Date.now() + 5000));
    const start = Date.now();
    await deliver('workflow_run', workflowRun());
    const safeAt = await runInDurableObject(stub, (_, state) => {
      const [row] = state.storage.sql.exec<{ json: string }>('SELECT json FROM history').toArray();
      return (JSON.parse(row!.json) as { safeAt: number }[])[0]!.safeAt;
    });
    expect(safeAt - start).toBeGreaterThanOrEqual(60_000);
    // La alarma que estaba a punto se vuelve a poner para entonces.
    await runDurableObjectAlarm(stub);
    expect(await runInDurableObject(stub, (_, state) => state.storage.getAlarm())).toBe(safeAt);
  });

  it('si se retira la invitación a su dueña, sus códigos dejan de valer', async () => {
    const { code } = await invite(ada);
    const out = new Browser({ INVITED_GITHUB_IDS: '42' });
    const res = await out.go('/api/p/ciudad-ada/live', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    expect(res.status).toBe(404);
  });

  it('borrar la cuenta corta a todo el mundo', async () => {
    const guest = await watch('ciudad-bea', (await invite(bea)).code);
    await bea.go('/api/my/account', { method: 'DELETE', headers: await ours(bea) });
    await settle(() => guest.closed !== null);
    expect(guest.closed).toBe(4401);
    bea = await person(42, 'bea');
    revisions.delete(bea);
    await save(bea, following('ciudad-bea'));
  });

  it('desde otra web, sin código o sin pedir un WebSocket, no se abre', async () => {
    const { code } = await invite(ada);
    for (const headers of [
      { Origin: 'https://otra.test' },
      { Origin: '' },
      { 'Sec-WebSocket-Protocol': 'myzum.v1' },
      { 'Sec-WebSocket-Protocol': code },
      { 'Sec-WebSocket-Protocol': `myzum.v1, ${code}, mas` },
      { 'Sec-WebSocket-Protocol': `myzum.v2, ${code}` },
      { 'Sec-WebSocket-Protocol': `myzum.v1, ${'x'.repeat(43)}` },
    ]) {
      expect((await knock('ciudad-ada', code, headers)).status, JSON.stringify(headers)).toBe(403);
    }
    expect((await knock('ciudad-ada', code, { Upgrade: '' })).status).toBe(404);
    expect((await knock('no-existe', code)).status).toBe(404);
  });

  it('quien mira solo puede latir', async () => {
    const guest = await watch('ciudad-ada', (await invite(ada)).code);
    guest.say('ping');
    await settle(() => guest.got.at(-1)?.['type'] === 'pong');
    expect(guest.got.at(-1)).toEqual({ type: 'pong' });
    guest.say('{"type":"emote","emote":"wave"}');
    await settle(() => guest.closed !== null);
    expect(guest.closed).toBe(4400);
  });

  it('un código que se reparte demasiado no deja fuera al resto', async () => {
    const [popular, other] = [await invite(ada), await invite(ada)];
    await crowd(popular.code);
    expect((await knock('ciudad-ada', popular.code)).status).toBe(429);
    expect((await knock('ciudad-ada', other.code)).status).toBe(101);
  });
});
