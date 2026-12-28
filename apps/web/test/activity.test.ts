import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Activity } from '../src/activity.ts';
import type { Look } from '../src/modes.ts';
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

/** Todos los edificios igual. */
const all = (ids: string[], look: Look) => new Map(ids.map((id) => [id, look] as const));

const playing = (scenario: Scenario) => {
  const activity = new Activity(['solo']);
  activity.watch(all(['solo'], 'sim'));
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
    activity.watch(all(['a', 'b'], 'sim'));
    vi.advanceTimersByTime(60_000);
    expect(heard).toHaveBeenCalled();
    activity.watch(all(['a', 'b'], 'calm'));
    heard.mockClear();
    vi.advanceTimersByTime(600_000);
    expect(heard).not.toHaveBeenCalled();
    expect([activity.log('a'), activity.log('b'), activity.on('a')]).toEqual([[], [], false]);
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
      activity.watch(all(['solo'], 'sim'));
      activity.play('solo', scenario);
      vi.advanceTimersByTime(60_000);
      activity.watch(new Map());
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

  it('cada edificio va a lo suyo, y cambiar uno no toca los demás (ADR 0046)', () => {
    const at = Date.UTC(2026, 11, 28);
    const real = (projectId: string) =>
      ({ mode: 'full', projectId, kind: 'ci.run', status: 'success', at }) as const;
    const activity = new Activity(['a', 'b', 'c']);
    const looks = new Map<string, Look>([
      ['a', 'live'],
      ['b', 'sim'],
      ['c', 'calm'],
    ]);
    activity.watch(looks);
    for (const id of ['a', 'b', 'c']) activity.receive(real(id));
    expect(['a', 'b', 'c'].map((id) => activity.log(id).length)).toEqual([1, 0, 0]);
    activity.play('a', 'broken');
    activity.play('c', 'broken');
    activity.play('b', 'broken');
    vi.advanceTimersByTime(60_000);
    // Lo inventado solo entra donde se ha pedido.
    expect(activity.log('a')).toHaveLength(1);
    expect(activity.log('b').length).toBeGreaterThan(1);
    expect(activity.log('c')).toEqual([]);
    expect([activity.live('a'), activity.live('b'), activity.on('c')]).toEqual([
      true,
      false,
      false,
    ]);
    const heard = vi.fn();
    activity.listen(heard);
    activity.watch(new Map(looks).set('b', 'calm'));
    expect(heard.mock.calls).toEqual([['b', null]]);
    expect([activity.log('a').length, activity.log('b').length]).toEqual([1, 0]);
  });

  it('con la pestaña oculta el tiempo no corre', () => {
    const activity = new Activity(['solo']);
    activity.watch(all(['solo'], 'sim'));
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
        activity.watch(new Map());
      }
    }
  });
});
