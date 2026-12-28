import { describe, expect, it } from 'vitest';
import type { VisitorEvent } from '@myzum/shared';
import {
  assign,
  buildGrid,
  createAgent,
  createRng,
  PRIORITY,
  react,
  release,
  roomAt,
  signalFromVisitorEvent,
  stepAgent,
} from '../src/core/index.ts';
import type { Agent, World } from '../src/core/index.ts';
import { webAppPreset } from '../src/presets/index.ts';

const world = (seed = 42): World => ({
  grid: buildGrid(webAppPreset),
  preset: webAppPreset,
  rng: createRng(seed),
  claims: new Map(),
});

const run = (agents: Agent[], w: World, seconds: number, onStep?: (a: Agent) => void) => {
  for (let t = 0; t < seconds; t += 0.1)
    for (const a of agents) {
      stepAgent(a, 0.1, w);
      onStep?.(a);
    }
};

describe('agentes', () => {
  it('sin trabajo se mueven por donde quieren, nunca atraviesan nada y no comparten silla', () => {
    const w = world();
    const agents = webAppPreset.agents.map((d) => createAgent(d, webAppPreset, w));
    const seen = new Set<string>();
    const visited = new Set<string>();
    run(agents, w, 20 * 60, (a) => {
      seen.add(a.state);
      const i = Math.floor(a.x);
      const j = Math.floor(a.z);
      const room = roomAt(webAppPreset, { i, j });
      if (room) visited.add(room.kind);
      if (a.state === 'resting') {
        const near = agents.filter((b) => b.state === 'resting' && b.x === a.x && b.z === a.z);
        expect(near).toHaveLength(1);
      }
      expect(w.grid.isBlocked(i, j), `${a.def.id} en ${i},${j}`).toBe(false);
    });
    // Sentado en su mesa (`seated`), nunca: eso es trabajar.
    expect(seen).toEqual(new Set(['resting', 'walking', 'interacting', 'idle']));
    expect(visited.size).toBe(webAppPreset.rooms.length);
  });

  it('es determinista con la misma semilla', () => {
    const snapshot = (seed: number) => {
      const w = world(seed);
      const agents = webAppPreset.agents.map((d) => createAgent(d, webAppPreset, w));
      run(agents, w, 120);
      return agents.map((a) => [a.x.toFixed(3), a.z.toFixed(3), a.state]);
    };
    expect(snapshot(7)).toEqual(snapshot(7));
    expect(snapshot(7)).not.toEqual(snapshot(8));
  });

  it('una rutina no interrumpe una reacción, pero una urgencia sí', () => {
    const w = world();
    const a = createAgent(webAppPreset.agents[0]!, webAppPreset, w);
    const task = { activity: { kind: 'idle' as const, seconds: 30 } };
    expect(assign(a, [task], PRIORITY.event)).toBe(true);
    expect(assign(a, [task], PRIORITY.routine)).toBe(false);
    expect(assign(a, [task], PRIORITY.urgent)).toBe(true);
  });

  it('al soltar una urgencia deja de correr, queda libre y atiende lo siguiente', () => {
    const w = world();
    const a = createAgent(webAppPreset.agents[0]!, webAppPreset, w);
    const far = webAppPreset.seats.find((s) => s.room !== a.seat.room)!;
    const idle = { kind: 'idle' as const, seconds: 30 };
    assign(a, [{ target: far.at, run: true, activity: idle }], PRIORITY.urgent);
    run([a], w, 0.5);
    expect(a.state).toBe('running');
    release(a);
    stepAgent(a, 0.1, w);
    expect(a.state).not.toBe('running');
    expect(assign(a, [{ activity: idle }], PRIORITY.event)).toBe(true);
  });

  it('una tarea le lleva a su mesa y, al acabar, vuelve a estar libre', () => {
    const w = world();
    const devops = webAppPreset.agents.find((a) => a.role === 'devops')!;
    const a = createAgent(devops, webAppPreset, w);
    const { orders } = react(
      { projectId: 'p', category: 'build', outcome: 'running' },
      webAppPreset,
    );
    const order = orders.find((o) => o.agentId === devops.id)!;
    assign(a, order.tasks, order.priority);
    run([a], w, 60);
    expect(a.state).toBe('seated');
    expect([Math.floor(a.x), Math.floor(a.z)]).toEqual([a.seat.at.i, a.seat.at.j]);
    run([a], w, 120);
    expect(a.state).not.toBe('seated');
    expect(a.priority).toBe(PRIORITY.routine);
  });

  it('quien viene de visita se queda en la recepción', () => {
    const guest = { id: '@visita', role: 'data' as const, name: 'Tú', seat: '' };
    const preset = { ...webAppPreset, guests: [guest] };
    const w = { ...world(), preset };
    const a = createAgent(guest, preset, w);
    run([a], w, 10 * 60, () => {
      const at = { i: Math.floor(a.x), j: Math.floor(a.z) };
      expect(roomAt(preset, at)?.kind).toBe('reception');
    });
  });
});

describe('reacciones', () => {
  const at = Date.UTC(2026, 11, 16, 15);

  it('traduce eventos completos y seguros a la misma señal', () => {
    const full: VisitorEvent = {
      mode: 'full',
      projectId: 'p',
      kind: 'ci.run',
      status: 'failure',
      at,
    };
    const safe: VisitorEvent = {
      mode: 'safe',
      projectId: 'p',
      action: 'building',
      outcome: 'fail',
      at,
    };
    expect(signalFromVisitorEvent(full)).toEqual(signalFromVisitorEvent(safe));
  });

  it('un build fallido pone los racks en rojo y el devops corre a CI/CD', () => {
    const w = world();
    const reaction = react({ projectId: 'p', category: 'build', outcome: 'fail' }, webAppPreset);
    expect(reaction.effects).toContainEqual({ type: 'racks', state: 'fail' });
    expect(reaction.logKey).toBe('log.build.fail');
    const devops = webAppPreset.agents.find((a) => a.role === 'devops')!;
    const order = reaction.orders.find((o) => o.agentId === devops.id)!;
    expect(order.priority).toBe(PRIORITY.urgent);

    const agent = createAgent(devops, webAppPreset, w);
    assign(agent, order.tasks, order.priority);
    stepAgent(agent, 0.1, w);
    expect(agent.state).toBe('running');
    run([agent], w, 30);
    expect(roomAt(webAppPreset, { i: Math.floor(agent.x), j: Math.floor(agent.z) })?.kind).toBe(
      'cicd',
    );
  });

  it('una alerta de seguridad enciende la alarma y moviliza al agente de seguridad', () => {
    const r = react({ projectId: 'p', category: 'security', outcome: 'fail' }, webAppPreset);
    expect(r.effects).toContainEqual({ type: 'alarm', on: true });
    const sec = webAppPreset.agents.find((a) => a.role === 'security')!;
    expect(r.orders.map((o) => o.agentId)).toContain(sec.id);
  });

  it('es pura: misma señal, misma reacción', () => {
    const s = { projectId: 'p', category: 'deploy', outcome: 'ok' } as const;
    expect(react(s, webAppPreset)).toEqual(react(s, webAppPreset));
  });
});
