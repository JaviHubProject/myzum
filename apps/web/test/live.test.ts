import { CLOSE_NOT_VALID, INVITE_DAYS, inviteCode, LIVE_PROTOCOL, PING, PONG } from '@myzum/shared';
import type { CrewMember, VisitorEvent } from '@myzum/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Activity, detailOf } from '../src/activity.ts';
import { DAYS } from '../src/edit/guests.ts';
import { codeIn, dropCodes, LIVE, LiveLink, saveCode, savedCode } from '../src/live.ts';
import type { LinkState } from '../src/live.ts';

const CODE = 'aB3-_'.repeat(8) + 'xyz';
const T = Date.UTC(2026, 11, 27, 12);
const build = (
  status: 'in_progress' | 'success' | 'failure',
  at: number,
  more = {},
): VisitorEvent => ({
  mode: 'full',
  projectId: 'tienda',
  kind: 'ci.run',
  status,
  at,
  ...more,
});

it('las copias son las de @myzum/shared', () => {
  expect(LIVE).toEqual({
    protocol: LIVE_PROTOCOL,
    notValid: CLOSE_NOT_VALID,
    ping: PING,
    pong: PONG,
  });
  expect(DAYS).toEqual(INVITE_DAYS);
  expect(inviteCode.safeParse(CODE).success).toBe(true);
});

it('saca el código de lo que se pega, y de nada más', () => {
  for (const good of [CODE, `  ${CODE}\n`, `https://x.test/p/ada#k=${CODE}`, `#k=${CODE}`]) {
    expect(codeIn(good), good).toBe(CODE);
  }
  for (const bad of ['', 'x', `${CODE}a`, CODE.slice(1), `#proyecto-${CODE}`, `?k=${CODE}`]) {
    expect(codeIn(bad), bad).toBeNull();
  }
});

it('al salir de la cuenta no queda ningún código en la pestaña', () => {
  const kept: Record<string, string> = { 'myzum:draft': 'x' };
  const store = Object.defineProperties(kept, {
    setItem: { value: (k: string, v: string) => void (kept[k] = v) },
    getItem: { value: (k: string) => kept[k] ?? null },
    removeItem: { value: (k: string) => Reflect.deleteProperty(kept, k) },
  });
  vi.stubGlobal('sessionStorage', store);
  saveCode('ada', CODE);
  saveCode('bea', CODE);
  expect(savedCode('ada')).toBe(CODE);
  dropCodes();
  expect([savedCode('ada'), savedCode('bea')]).toEqual([null, null]);
  expect(Object.keys(kept)).toEqual(['myzum:draft']);
  vi.unstubAllGlobals();
});

describe('la actividad real', () => {
  const [LIVE, SIM] = [
    new Map([['tienda', 'live'] as const]),
    new Map([['tienda', 'sim'] as const]),
  ];
  it('no se mezcla con la inventada ni inventa un "en verde"', () => {
    vi.useFakeTimers();
    vi.stubGlobal('document', { hidden: false });
    const activity = new Activity(['tienda']);
    activity.watch(SIM);
    activity.play('tienda', 'broken');
    vi.advanceTimersByTime(3000);
    expect(activity.log('tienda').length).toBeGreaterThan(0);
    activity.watch(LIVE);
    expect([activity.live('tienda'), activity.log('tienda'), activity.health('tienda')]).toEqual([
      true,
      [],
      null,
    ]);
    vi.advanceTimersByTime(60_000);
    expect(activity.log('tienda')).toEqual([]);
    activity.watch(SIM);
    activity.receive(build('failure', T));
    expect(activity.live('tienda')).toBe(false);
    expect(activity.log('tienda')).toEqual([]);
    activity.watch(new Map());
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('lo repetido y lo atrasado, que llegan al reconectar, no cuentan', () => {
    const activity = new Activity(['tienda']);
    activity.watch(LIVE);
    const heard = vi.fn();
    activity.listen(heard);
    activity.receive(build('in_progress', T));
    activity.receive(build('failure', T + 5));
    activity.receive(build('failure', T + 5));
    activity.receive(build('in_progress', T));
    expect(heard).toHaveBeenCalledTimes(2);
    expect(activity.health('tienda')).toBe('fail');
    activity.receive(build('success', T + 9));
    expect(activity.health('tienda')).toBe('ok');
  });

  it('enseña los detalles que hayan llegado, y ninguno más', () => {
    const activity = new Activity(['tienda']);
    activity.watch(LIVE);
    activity.receive(build('success', T, { ref: 'main', message: 'fix', actor: 'ada' }));
    expect(detailOf(activity.log('tienda')[0]!)).toBe('main · «fix» · @ada');
    activity.receive(build('success', T + 1));
    expect(detailOf(activity.log('tienda')[0]!)).toBe('');
  });
});

describe('la conexión', () => {
  class Socket extends EventTarget {
    static readonly OPEN = 1;
    static all: Socket[] = [];
    readyState = 1;
    sent: string[] = [];
    readonly url: string;
    readonly protocols: string[];
    constructor(url: string, protocols: string[]) {
      super();
      [this.url, this.protocols] = [url, protocols];
      Socket.all.push(this);
    }
    send(text: string) {
      this.sent.push(text);
    }
    close(code = 1005) {
      if (this.readyState === 3) return;
      this.readyState = 3;
      this.dispatchEvent(Object.assign(new Event('close'), { code }));
    }
    say(data: unknown) {
      const text = typeof data === 'string' ? data : JSON.stringify(data);
      this.dispatchEvent(Object.assign(new Event('message'), { data: text }));
    }
  }
  let answer: () => Response;
  const asked: { url: string; body: string }[] = [];
  const states: LinkState[] = [];
  const events: VisitorEvent[] = [];
  const crew: CrewMember[] = [];
  const connect = async () => {
    const link = new LiveLink({
      slug: 'ada',
      code: CODE,
      onMode: () => undefined,
      onEvent: (e) => events.push(e),
      onCrew: (m) => crew.push(m),
      onState: (s) => states.push(s),
    });
    await link.start();
    return link;
  };
  beforeEach(() => {
    vi.useFakeTimers({ now: T });
    for (const list of [Socket.all, asked, states, events]) list.length = 0;
    answer = () =>
      Response.json({ until: T + 1e9, now: { mode: 'full', events: [build('success', T)] } });
    vi.stubGlobal('location', { protocol: 'https:', host: 'myzum.test' });
    vi.stubGlobal('WebSocket', Socket);
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      asked.push({ url, body: String(init.body) });
      return Promise.resolve(answer());
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('el código nunca va en una dirección', async () => {
    const link = await connect();
    expect(asked[0]?.url).toBe('/api/p/ada/live');
    expect(Socket.all[0]?.url).toBe('wss://myzum.test/api/p/ada/live');
    expect(Socket.all[0]?.protocols).toEqual([LIVE_PROTOCOL, CODE]);
    expect(events).toHaveLength(1);
    Socket.all[0]?.say({ type: 'hello', protocol: 1, mode: 'full', receptionEnabled: false });
    Socket.all[0]?.say({ type: 'event', event: build('failure', T + 1) });
    expect([states, events.length]).toEqual([['live'], 2]);
    link.stop();
  });

  it('si se corta, se pone al día y lo intenta cada vez más despacio', async () => {
    const link = await connect();
    const waits: number[] = [];
    for (let i = 0; i < 7; i++) {
      const before = Socket.all.length;
      Socket.all.at(-1)?.close();
      let waited = 0;
      while (Socket.all.length === before) {
        await vi.advanceTimersByTimeAsync(1000);
        waited++;
      }
      waits.push(waited);
    }
    expect(waits).toEqual([2, 4, 8, 16, 32, 60, 60]);
    expect(asked).toHaveLength(8);
    link.stop();
    Socket.all.at(-1)?.close();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(asked).toHaveLength(8);
  });

  it('un código anulado o caducado se acaba, sin volver a intentarlo', async () => {
    await connect();
    Socket.all[0]?.close(CLOSE_NOT_VALID);
    expect(states).toEqual(['refused']);
    answer = () => new Response('{}', { status: 403 });
    await connect();
    expect(states).toEqual(['refused', 'refused']);
    answer = () => Response.json({ until: T + 60_000, now: { mode: 'full', events: [] } });
    await connect();
    await vi.advanceTimersByTimeAsync(100_000);
    expect(states).toEqual(['refused', 'refused', 'refused']);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(asked).toHaveLength(3);
  });

  it('una conexión muerta se nota porque no contesta al latido', async () => {
    const link = await connect();
    const [socket] = Socket.all;
    await vi.advanceTimersByTimeAsync(45_000);
    expect(socket?.sent).toEqual([PING]);
    socket?.say(PONG);
    await vi.advanceTimersByTimeAsync(45_000);
    expect(states).toEqual([]);
    await vi.advanceTimersByTimeAsync(45_000);
    expect(states).toEqual(['waiting']);
    link.stop();
  });
});
