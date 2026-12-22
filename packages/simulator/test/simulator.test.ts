import { myzumEvent } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { MEAN_GAP, SCENARIOS, Simulator, STORIES } from '../src/index.ts';

const IDS = ['tienda', 'notas', 'faro'];
const EPOCH = Date.UTC(2026, 11, 22);
const run = (seed: number, seconds: number, step = 1, ids = IDS) => {
  const sim = new Simulator(ids, seed, EPOCH);
  const out = [];
  for (let t = step; t <= seconds; t += step) out.push(...sim.advance(t));
  return out;
};

describe('simulador', () => {
  it('con cualquier semilla: eventos válidos, en orden y solo de los proyectos dados', () => {
    for (let seed = 0; seed < 60; seed++) {
      const events = run(seed, 600);
      expect(events.length, `${seed}`).toBeGreaterThan(20);
      let last = 0;
      for (const { at, event } of events) {
        expect(myzumEvent.safeParse(event).success).toBe(true);
        expect(IDS).toContain(event.projectId);
        expect(at).toBeGreaterThanOrEqual(last);
        last = at;
      }
      expect(new Set(events.map((e) => e.event.id)).size).toBe(events.length);
    }
  });

  it('es determinista, y da igual cada cuánto se le pregunte', () => {
    expect(run(7, 300, 1)).toEqual(run(7, 300, 1));
    expect(run(7, 300, 0.25)).toEqual(run(7, 300, 5));
    expect(run(7, 300)).not.toEqual(run(8, 300));
  });

  it('no inventa personas ni datos que parezcan reales, ni visitantes (T29)', () => {
    for (const { event } of run(3, 3000)) {
      expect(Object.keys(event).sort()).toEqual(
        ['connector', 'id', 'kind', 'occurredAt', 'projectId', 'receivedAt', 'status'].sort(),
      );
      expect(event.id).toMatch(/^sim-/);
      expect(event.connector).toBe('manual');
    }
  });

  it('un proyecto no cuenta dos historias a la vez, y todas acaban bien', () => {
    for (const [name, steps] of Object.entries(STORIES)) {
      expect(['success', 'resolved'], name).toContain(steps.at(-1)![1]);
    }
    const bad = new Map<string, number>();
    for (const { at, event } of run(5, 4000)) {
      const broken = event.status === 'failure' || event.status === 'opened';
      if (broken) bad.set(event.projectId, at);
      else if (event.status === 'success' || event.status === 'resolved')
        bad.delete(event.projectId);
    }
    for (const since of bad.values()) expect(since).toBeGreaterThan(4000 - 60);
  });

  it('se puede provocar una historia, que sustituye a la que hubiera', () => {
    for (const scenario of SCENARIOS) {
      const sim = new Simulator(['solo'], 1, EPOCH);
      sim.advance(2);
      sim.play('solo', scenario, 3);
      const [first] = sim.advance(3);
      expect([first!.event.kind, first!.event.status]).toEqual(STORIES[scenario][0]!.slice(0, 2));
      const rest = sim.advance(3 + 60).slice(0, STORIES[scenario].length - 1);
      expect(rest.map((e) => [e.event.kind, e.event.status])).toEqual(
        STORIES[scenario].slice(1).map((s) => s.slice(0, 2)),
      );
    }
  });

  it('un proyecto desconocido o ninguno no lo rompen', () => {
    const sim = new Simulator([], 1, EPOCH);
    sim.play('nadie', 'ship', 0);
    expect(sim.advance(1000)).toEqual([]);
  });

  it('el ritmo no se dispara: con muchos proyectos sigue siendo legible', () => {
    const ids = Array.from({ length: 50 }, (_, i) => `p-${i}`);
    const perMinute = run(9, 3600, 1, ids).length / 60;
    expect(perMinute).toBeLessThan((60 / (MEAN_GAP + 2)) * 5 * 1.3);
    expect(perMinute).toBeGreaterThan(5);
  });
});
