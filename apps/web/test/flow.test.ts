import { describe, expect, it } from 'vitest';
import { STORIES } from '@myzum/simulator';
import { signalFromVisitorEvent } from '@myzum/engine';
import type { FullVisitorEvent } from '@myzum/shared';
import { Activity } from '../src/activity.ts';
import { changesOf, partsOfStep } from '../src/flow.ts';

const T = Date.UTC(2026, 11, 29);
const [A, B] = ['a'.repeat(40), 'b'.repeat(40)];
const run = (over: Partial<FullVisitorEvent>): FullVisitorEvent => ({
  ...{ mode: 'full', projectId: 'myzum', kind: 'ci.run', status: 'success', at: T },
  ...over,
});
const watching = (...events: FullVisitorEvent[]) => {
  const activity = new Activity(['myzum']);
  activity.watch(new Map([['myzum', 'live']]));
  for (const e of events) activity.receive(e);
  return activity;
};

describe('el camino de cada cambio (ADR 0048)', () => {
  it('junta por commit los pasos de cada cambio, con lo último de cada uno', () => {
    const told = { message: 'feat: muebles', ref: 'main', actor: 'ada' };
    const activity = watching(
      run({ sha: A, workflow: 'CI', stage: 'build', status: 'in_progress', ...told }),
      run({ sha: A, workflow: 'CodeQL', stage: 'scan', status: 'in_progress', at: T + 1 }),
      run({ sha: B, workflow: 'CI', stage: 'build', status: 'failure', at: T + 2 }),
      run({ sha: A, workflow: 'CI', stage: 'build', at: T + 3 }),
    );
    const [first, second] = changesOf(activity.log('myzum'));
    expect(first).toMatchObject({ title: 'feat: muebles', ref: 'main', actor: 'ada', at: T + 3 });
    expect(first?.steps.map((s) => [s.name, s.outcome])).toEqual([
      ['CI', 'ok'],
      ['CodeQL', 'running'],
    ]);
    expect(second?.steps).toMatchObject([{ name: 'CI', outcome: 'fail' }]);
    // Lo que agrupa no se enseña: es un dato más.
    expect(first).not.toHaveProperty('sha');
  });

  it('que un workflow vaya bien no tapa que otro haya fallado', () => {
    const activity = watching(
      run({ workflow: 'CI', status: 'failure' }),
      run({ workflow: 'CodeQL', stage: 'scan', at: T + 1 }),
    );
    expect(activity.health('myzum')).toBe('fail');
    activity.receive(run({ workflow: 'CI', at: T + 2 }));
    expect(activity.health('myzum')).toBe('ok');
  });

  it('sin commits, los avisos seguidos son un cambio, y no se inventa cómo ha acabado ninguno', () => {
    const minute = 60_000;
    const activity = watching(
      run({ status: 'in_progress' }),
      run({ kind: 'ci.check', at: T + minute }),
      run({ status: 'in_progress', at: T + 90 * minute }),
    );
    const seen = () => changesOf(activity.log('myzum')).map((c) => c.steps.map((s) => s.outcome));
    expect(seen()).toEqual([['running'], ['running', 'ok']]);
  });

  it('el fallo de una persona no se le apunta a otra', () => {
    const activity = watching(
      run({ status: 'in_progress', actor: 'ada', message: 'feat: a' }),
      run({ status: 'failure', actor: 'bob', message: 'fix: b', at: T + 1 }),
    );
    const changes = changesOf(activity.log('myzum'));
    expect(changes.map((c) => [c.actor, c.title, c.steps[0]?.outcome])).toEqual([
      ['bob', 'fix: b', 'fail'],
      ['ada', 'feat: a', 'running'],
    ]);
  });

  it('ni las alertas ni las tareas de los robots son un cambio', () => {
    const activity = watching(
      run({ kind: 'security.alert', status: 'opened' }),
      run({ workflow: 'npm in /. - Update', stage: 'upkeep' }),
    );
    expect(changesOf(activity.log('myzum'))).toEqual([]);
  });

  it('las historias inventadas también tienen camino, y acaba bien', () => {
    for (const [name, story] of Object.entries(STORIES)) {
      let at = T;
      const log = story.map(([kind, status, seconds]) => {
        const s = signalFromVisitorEvent(run({ kind, status, at: (at += seconds * 1000) }));
        return { category: s.category, outcome: s.outcome, at };
      });
      const [last] = changesOf(log.reverse(), true);
      expect(last?.steps.length, name).toBeGreaterThan(0);
      expect(
        last?.steps.every((s) => s.outcome === 'ok'),
        name,
      ).toBe(true);
    }
  });

  it('los trabajos van dentro de su workflow, y cada uno a su sala (ADR 0049)', () => {
    const job = (over: Partial<FullVisitorEvent>) =>
      run({ kind: 'ci.job', sha: A, workflow: 'CI', ...over });
    const activity = watching(
      run({ sha: A, workflow: 'CI', stage: 'build', status: 'in_progress' }),
      job({ job: 'gitleaks', stage: 'scan', status: 'in_progress', at: T + 1 }),
      job({ job: 'tests', stage: 'test', status: 'failure', at: T + 2 }),
      job({ job: 'gitleaks', stage: 'scan', at: T + 3 }),
      // De este workflow no se sabe nada: no se inventa cómo va.
      job({ workflow: 'Otro', job: 'suelto', at: T + 4 }),
    );
    const [change] = changesOf(activity.log('myzum'));
    expect(change?.steps).toMatchObject([{ name: 'CI', outcome: 'running' }]);
    const parts = change?.steps.flatMap(partsOfStep) ?? [];
    expect(parts.map((s) => [s.name, s.stage, s.outcome])).toEqual([
      ['gitleaks', 'scan', 'ok'],
      ['tests', 'test', 'fail'],
    ]);
    // Cómo está el proyecto lo dice el workflow: puede haber previsto que ese trabajo falle.
    expect(activity.health('myzum')).toBe('running');
    activity.receive(run({ sha: A, workflow: 'CI', stage: 'build', at: T + 5 }));
    expect(activity.health('myzum')).toBe('ok');
  });

  it('muchos trabajos seguidos no se llevan a su workflow', () => {
    const activity = watching(run({ sha: A, workflow: 'CI', status: 'in_progress' }));
    for (let i = 1; i < 120; i++) {
      const job = { job: `lote ${i}`, at: T + i };
      activity.receive(run({ kind: 'ci.job', sha: A, workflow: 'CI', ...job }));
    }
    expect(activity.health('myzum')).toBe('running');
    const [change] = changesOf(activity.log('myzum'));
    expect(change?.steps[0]?.jobs?.length).toBe(40);
  });
});
