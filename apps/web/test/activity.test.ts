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

  /**
   * Repite una historia con semillas fijas y comprueba el estado en cada suceso, no cada cierto
   * tiempo: dos cosas pueden pasar en el mismo instante. Devuelve los estados vistos.
   */
  function follow(scenario: Scenario): Set<string> {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 150; seed++) {
      vi.stubGlobal('crypto', { getRandomValues: (to: Uint32Array) => to.fill(seed) });
      const activity = new Activity(['solo']);
      let [alert, broken] = [false, false];
      activity.listen((_id, signal) => {
        if (!signal) return;
        const { category, outcome } = signal;
        const wasAlert = alert;
        // Una alerta solo la cierra su resolución; los tests rotos, cualquier otra cosa en verde.
        if (category === 'security') alert = outcome === 'ok' ? false : alert || outcome === 'fail';
        else broken = outcome === 'ok' ? false : broken || outcome === 'fail';
        const now = activity.health('solo');
        const rest = outcome === 'running' ? 'running' : 'ok';
        expect(now, `semilla ${seed}: ${category} ${outcome}`).toBe(
          alert || broken ? 'fail' : rest,
        );
        if (now) seen.add(now);
        if (wasAlert && category !== 'security' && outcome === 'ok') seen.add('verde con alerta');
        if (wasAlert && !alert) seen.add('alerta cerrada');
      });
      activity.start();
      activity.play('solo', scenario);
      vi.advanceTimersByTime(60_000);
      activity.stop();
    }
    vi.unstubAllGlobals();
    return seen;
  }

  it('romper los tests: rojo hasta que vuelven a pasar', () => {
    const seen = follow('broken');
    for (const state of ['fail', 'ok', 'running']) expect(seen).toContain(state);
  });

  it('una alerta solo se cierra con su resolución, no con un build en verde', () => {
    const seen = follow('alert');
    for (const state of ['fail', 'verde con alerta', 'alerta cerrada']) {
      expect(seen).toContain(state);
    }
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
