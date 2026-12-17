import { describe, expect, it } from 'vitest';
import {
  fullSnapshot,
  HOUR_MS,
  MAX_FULL_SNAPSHOT_EVENTS,
  MAX_SAFE_SNAPSHOT_EVENTS,
  safeSnapshot,
  simSnapshot,
  snapshotFor,
  visitorSnapshot,
  VISITOR_MODES,
} from '../src/index.ts';

const T = Date.UTC(2026, 11, 16, 15, 0, 0);
const full = { mode: 'full', projectId: 'tienda', kind: 'ci.run', status: 'success', at: T + 1234 };
const safe = { mode: 'safe', projectId: 'tienda', action: 'building', outcome: 'ok', at: T };

describe('snapshot por modo', () => {
  it('hay un esquema por cada modo', () => {
    expect(Object.keys(snapshotFor).sort()).toEqual([...VISITOR_MODES].sort());
  });

  it('acepta la forma válida de cada modo', () => {
    expect(fullSnapshot.safeParse({ mode: 'full', events: [full] }).success).toBe(true);
    expect(safeSnapshot.safeParse({ mode: 'safe', events: [safe] }).success).toBe(true);
    expect(simSnapshot.safeParse({ mode: 'sim' }).success).toBe(true);
  });

  it('no mezcla modos: cada snapshot solo admite eventos de su modo', () => {
    expect(fullSnapshot.safeParse({ mode: 'full', events: [safe] }).success).toBe(false);
    expect(safeSnapshot.safeParse({ mode: 'safe', events: [full] }).success).toBe(false);
    expect(safeSnapshot.safeParse({ mode: 'full', events: [] }).success).toBe(false);
  });

  it('el modo seguro rechaza horas sin redondear y campos sensibles', () => {
    const at = { ...safe, at: T + 60_000 };
    expect(safeSnapshot.safeParse({ mode: 'safe', events: [at] }).success).toBe(false);
    expect(T % HOUR_MS).toBe(0);
    for (const extra of [{ ref: 'main' }, { severity: 'high' }, { message: 'fix' }]) {
      const ev = { ...safe, ...extra };
      expect(safeSnapshot.safeParse({ mode: 'safe', events: [ev] }).success).toBe(false);
    }
  });

  it('simulación: no admite estado, recuentos ni marcas de tiempo', () => {
    for (const extra of [
      { events: [] },
      { events: [safe] },
      { projects: [] },
      { openAlerts: 0 },
      { at: T },
      { revision: 3 },
    ]) {
      expect(simSnapshot.safeParse({ mode: 'sim', ...extra }).success).toBe(false);
    }
  });

  it.each([
    ['full', { mode: 'full', events: [] }],
    ['safe', { mode: 'safe', events: [] }],
  ])('%s: sin hora del servidor ni revisión de la config', (_m, base) => {
    for (const extra of [{ at: T }, { generatedAt: T }, { revision: 3 }, { etag: 'x' }]) {
      expect(visitorSnapshot.safeParse({ ...base, ...extra }).success).toBe(false);
    }
  });

  it('acota el número de eventos', () => {
    const many = (ev: object, n: number) => Array.from({ length: n }, () => ev);
    expect(
      fullSnapshot.safeParse({ mode: 'full', events: many(full, MAX_FULL_SNAPSHOT_EVENTS + 1) })
        .success,
    ).toBe(false);
    expect(
      safeSnapshot.safeParse({ mode: 'safe', events: many(safe, MAX_SAFE_SNAPSHOT_EVENTS + 1) })
        .success,
    ).toBe(false);
  });

  it('el cliente distingue el snapshot por su modo', () => {
    expect(visitorSnapshot.parse({ mode: 'sim' })).toEqual({ mode: 'sim' });
    expect(visitorSnapshot.safeParse({ mode: 'otro' }).success).toBe(false);
  });
});
