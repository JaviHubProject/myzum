import { describe, expect, it } from 'vitest';
import {
  clientMessage,
  fullVisitorEvent,
  HOUR_MS,
  MAX_VISIBLE_VISITORS,
  myzumEvent,
  safeVisitorEvent,
  serverMessageFor,
} from '../src/index.ts';

const T = Date.UTC(2026, 11, 16, 15, 0, 0);

describe('MyzumEvent', () => {
  it('no admite campos fuera de la lista (p. ej. el email del autor)', () => {
    const ev = {
      id: '01JFAKEEVENT0000',
      projectId: 'tienda',
      connector: 'github',
      kind: 'ci.run',
      status: 'success',
      occurredAt: T,
      receivedAt: T,
    };
    expect(myzumEvent.safeParse(ev).success).toBe(true);
    expect(myzumEvent.safeParse({ ...ev, authorEmail: 'a@b.c' }).success).toBe(false);
    expect(myzumEvent.safeParse({ ...ev, files: ['src/x.ts'] }).success).toBe(false);
  });
});

describe('eventos de visitante por modo', () => {
  const safe = { mode: 'safe', projectId: 'tienda', action: 'deploying', outcome: 'ok', at: T };

  it('el modo seguro no admite ningún campo sensible', () => {
    expect(safeVisitorEvent.safeParse(safe).success).toBe(true);
    for (const extra of [
      { message: 'fix: x' },
      { ref: 'main' },
      { actor: 'ada' },
      { severity: 'high' },
      { openAlerts: 3 },
      { sha: 'a'.repeat(40) },
      { workflow: 'deploy' },
      { kind: 'security.alert' },
    ]) {
      expect(safeVisitorEvent.safeParse({ ...safe, ...extra }).success, JSON.stringify(extra)).toBe(
        false,
      );
    }
  });

  it('el modo seguro exige la hora redondeada', () => {
    expect(safeVisitorEvent.safeParse({ ...safe, at: T + 1234 }).success).toBe(false);
    expect(safeVisitorEvent.safeParse({ ...safe, at: T + HOUR_MS }).success).toBe(true);
  });

  it('el modo completo tampoco admite campos fuera de la lista', () => {
    const full = { mode: 'full', projectId: 'tienda', kind: 'ci.run', status: 'failure', at: T };
    expect(fullVisitorEvent.safeParse(full).success).toBe(true);
    expect(fullVisitorEvent.safeParse({ ...full, authorEmail: 'a@b.c' }).success).toBe(false);
  });
});

describe('mensajes WebSocket', () => {
  const safeEvent = {
    type: 'event',
    event: { mode: 'safe', projectId: 'tienda', action: 'building', outcome: 'running', at: T },
  };
  const fullEvent = {
    type: 'event',
    event: { mode: 'full', projectId: 'tienda', kind: 'ci.run', status: 'in_progress', at: T },
  };

  it('en simulación el servidor no puede enviar ningún evento', () => {
    expect(serverMessageFor.sim.safeParse(safeEvent).success).toBe(false);
    expect(serverMessageFor.sim.safeParse(fullEvent).success).toBe(false);
  });

  it('cada modo solo admite eventos de su propio modo', () => {
    expect(serverMessageFor.safe.safeParse(safeEvent).success).toBe(true);
    expect(serverMessageFor.safe.safeParse(fullEvent).success).toBe(false);
    expect(serverMessageFor.full.safeParse(fullEvent).success).toBe(true);
    expect(serverMessageFor.full.safeParse(safeEvent).success).toBe(false);
  });

  it(`la presencia no supera ${MAX_VISIBLE_VISITORS} visibles ni lleva IP o user-agent`, () => {
    const visitor = (i: number) => ({
      id: `visitor${String(i).padStart(4, '0')}`,
      label: { kind: 'anon', animal: 'libélula', n: (i % 99) + 1 },
    });
    const snap = (n: number) => ({
      type: 'presence.snapshot',
      visible: Array.from({ length: n }, (_, i) => visitor(i)),
      total: 57,
      you: 'visitor0000',
    });
    expect(serverMessageFor.sim.safeParse(snap(MAX_VISIBLE_VISITORS)).success).toBe(true);
    expect(serverMessageFor.sim.safeParse(snap(MAX_VISIBLE_VISITORS + 1)).success).toBe(false);
    const withIp = { type: 'presence.join', visitor: { ...visitor(1), ip: '203.0.113.7' } };
    expect(serverMessageFor.full.safeParse(withIp).success).toBe(false);
  });

  it('un nombre libre nunca puede declararse verificado', () => {
    const join = (label: unknown) => ({
      type: 'presence.join',
      visitor: { id: 'visitor0001', label },
    });
    expect(
      serverMessageFor.full.safeParse(join({ kind: 'named', name: 'Ada', verified: true })).success,
    ).toBe(false);
    expect(
      serverMessageFor.full.safeParse(join({ kind: 'named', name: 'Ada', verified: false }))
        .success,
    ).toBe(true);
  });

  it('el cliente solo puede enviar emotes predefinidos', () => {
    expect(clientMessage.safeParse({ type: 'emote', emote: 'wave' }).success).toBe(true);
    expect(clientMessage.safeParse({ type: 'emote', emote: 'hola, soy el dueño' }).success).toBe(
      false,
    );
    expect(clientMessage.safeParse({ type: 'chat', text: 'hola' }).success).toBe(false);
    expect(clientMessage.safeParse({ type: 'emote', emote: 'wave', mode: 'full' }).success).toBe(
      false,
    );
  });
});
