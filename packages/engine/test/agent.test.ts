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
});

const run = (agents: Agent[], w: World, seconds: number, onStep?: (a: Agent) => void) => {
  for (let t = 0; t < seconds; t += 0.1)
    for (const a of agents) {
      stepAgent(a, 0.1, w);
      onStep?.(a);
    }
};

describe('agentes', () => {
  it('durante 20 minutos nunca pisan una celda bloqueada y alternan trabajo y pausas', () => {
    const w = world();
    const agents = webAppPreset.agents.map((d) => createAgent(d, webAppPreset, w));
    const seen = new Set<string>();
    run(agents, w, 20 * 60, (a) => {
      seen.add(a.state);
      const i = Math.floor(a.x);
      const j = Math.floor(a.z);
      expect(w.grid.isBlocked(i, j), `${a.def.id} en ${i},${j}`).toBe(false);
    });
    expect(seen).toEqual(new Set(['seated', 'walking', 'interacting', 'idle']));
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

  it('al soltar una urgencia deja de correr, vuelve a su sitio y atiende lo siguiente', () => {
    const w = world();
    const a = createAgent(webAppPreset.agents[0]!, webAppPreset, w);
    const far = webAppPreset.seats.find((s) => s.room !== a.seat.room)!;
    const idle = { kind: 'idle' as const, seconds: 30 };
    assign(a, [{ target: far.at, run: true, activity: idle }], PRIORITY.urgent);
    run([a], w, 0.5);
    expect(a.state).toBe('running');
    release(a);
    stepAgent(a, 0.1, w);
    expect(a.state).toBe('walking');
    for (let t = 0; t < 200 && a.state !== 'seated'; t++) stepAgent(a, 0.1, w);
    expect([Math.floor(a.x), Math.floor(a.z)]).toEqual([a.seat.at.i, a.seat.at.j]);
    expect(assign(a, [{ activity: idle }], PRIORITY.event)).toBe(true);
  });

  it('quien vuelve a su sitio tras una urgencia puede atender un evento', () => {
    const w = world();
    const a = createAgent(webAppPreset.agents[0]!, webAppPreset, w);
    assign(a, [{ target: a.seat.at, activity: { kind: 'sit' } }], PRIORITY.urgent);
    stepAgent(a, 0.1, w);
    expect(a.state).toBe('seated');
    expect(assign(a, [{ activity: { kind: 'idle', seconds: 1 } }], PRIORITY.event)).toBe(true);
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
    const reaction = react(
      { projectId: 'p', category: 'build', outcome: 'fail' },
      webAppPreset,
      w.grid,
    );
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
    const w = world();
    const r = react(
      { projectId: 'p', category: 'security', outcome: 'fail' },
      webAppPreset,
      w.grid,
    );
    expect(r.effects).toContainEqual({ type: 'alarm', on: true });
    const sec = webAppPreset.agents.find((a) => a.role === 'security')!;
    expect(r.orders.map((o) => o.agentId)).toContain(sec.id);
  });

  it('es pura: misma señal, misma reacción', () => {
    const w = world();
    const s = { projectId: 'p', category: 'deploy', outcome: 'ok' } as const;
    expect(react(s, webAppPreset, w.grid)).toEqual(react(s, webAppPreset, w.grid));
  });
});
