import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Activity } from '../src/activity.ts';
import { STRINGS } from '../src/i18n.ts';
import type { Scenario } from '@myzum/simulator';
import { STORIES } from '@myzum/simulator';

const page = { hidden: false };
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('document', page);
  page.hidden = false;
});
afterEach(() => vi.useRealTimers());

const playing = (scenario: Scenario) => {
  const activity = new Activity(['solo']);
  activity.start();
  activity.play('solo', scenario);
  return activity;
};

describe('actividad de la simulación', () => {
  it('apagada no hay nada, y al apagarla no queda rastro', () => {
    const activity = new Activity(['a', 'b']);
    const heard = vi.fn();
    activity.listen(heard);
    vi.advanceTimersByTime(60_000);
    activity.play('a', 'broken');
    expect(heard).not.toHaveBeenCalled();
    activity.start();
    vi.advanceTimersByTime(60_000);
    expect(heard).toHaveBeenCalled();
    activity.stop();
    heard.mockClear();
    vi.advanceTimersByTime(600_000);
    expect(heard).not.toHaveBeenCalled();
    expect([activity.log('a'), activity.log('b'), activity.on]).toEqual([[], [], false]);
  });

  it('romper los tests: rojo hasta que vuelven a pasar', () => {
    const activity = playing('broken');
    const seen = new Set([activity.health('solo')]);
    let wasRed = false;
    for (let i = 0; i < 120; i++) {
      vi.advanceTimersByTime(500);
      const now = activity.health('solo');
      seen.add(now);
      const top = activity.log('solo')[0]!;
      // Con los tests rotos, un build en marcha no apaga el rojo; que pasen, sí.
      if (wasRed && now !== 'fail') expect(top.outcome).toBe('ok');
      wasRed = now === 'fail';
    }
    expect([...seen].sort()).toEqual(['fail', 'ok', 'running']);
  });

  it('una alerta solo se cierra con su resolución, no con un build en verde', () => {
    const activity = playing('alert');
    expect(activity.health('solo')).toBe('fail');
    while (!activity.log('solo').some((e) => e.category === 'test')) vi.advanceTimersByTime(500);
    if (activity.log('solo')[0]!.category === 'test') expect(activity.health('solo')).toBe('fail');
    // Hasta que se cierre: por azar puede saltar otra alerta antes, y sigue siendo rojo.
    const top = () => activity.log('solo')[0]!;
    while (top().category !== 'security' || top().outcome !== 'ok') {
      expect(activity.health('solo')).toBe('fail');
      vi.advanceTimersByTime(500);
    }
    expect(activity.health('solo')).toBe('ok');
  });

  it('provocar algo limpia lo que hubiera a medias', () => {
    const activity = playing('alert');
    const heard = vi.fn();
    activity.listen(heard);
    activity.play('solo', 'ship');
    expect(heard.mock.calls[0]).toEqual(['solo', null]);
    expect(activity.health('solo')).toBe('running');
  });

  it('con la pestaña oculta el tiempo no corre', () => {
    const activity = new Activity(['solo']);
    activity.start();
    page.hidden = true;
    vi.advanceTimersByTime(3_600_000);
    expect(activity.log('solo')).toEqual([]);
  });

  it('todo lo que puede pasar tiene texto en los dos idiomas', () => {
    for (const locale of ['es', 'en'] as const) {
      for (const name of Object.keys(STORIES) as Scenario[]) {
        const activity = playing(name);
        const keys = new Set<string>();
        activity.listen((_id, s) => s && keys.add(`${s.category}.${s.outcome}`));
        vi.advanceTimersByTime(120_000);
        for (const k of keys) expect(STRINGS[locale].sim.log[k], `${locale} ${k}`).toBeTruthy();
        activity.stop();
      }
    }
  });
});
