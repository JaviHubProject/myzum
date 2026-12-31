import type { AgentRole, RoomItem, RoomKind } from '@myzum/shared';
import { LIMITS, ROOM_KINDS } from '@myzum/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createAgent, stepAgent } from '../src/core/agent.ts';
import { layoutOffice } from '../src/core/layout.ts';
import type { OfficeRoom } from '../src/core/layout.ts';
import { findPath } from '../src/core/astar.ts';
import type { Cell } from '../src/core/grid.ts';
import { buildGrid, freeCells, inRect } from '../src/core/preset.ts';
import type { PresetDef } from '../src/core/preset.ts';
import { createRng } from '../src/core/rng.ts';
import { webAppPreset } from '../src/presets/index.ts';

const room = (id: string, kind: RoomKind, agents: [string, AgentRole][] = []): OfficeRoom => ({
  id,
  kind,
  name: { es: `Sala ${id}` },
  agents: agents.map(([name, role]) => ({ id: name.toLowerCase(), name, role })),
});
const layout = (rooms: OfficeRoom[]) => layoutOffice(webAppPreset, rooms).preset;
/** Las salas del preset, tal como las cuenta un proyecto que no ha tocado nada. */
const usual = webAppPreset.rooms.map((r) => ({
  ...room(r.id, r.kind),
  name: r.name,
  agents: webAppPreset.agents
    .filter((a) => webAppPreset.seats.find((s) => s.id === a.seat)?.room === r.id)
    .map(({ id, name, role }) => ({ id, name, role })),
}));

describe('layoutOffice', () => {
  it('sin tocar nada, sale la planta de siempre', () => {
    const mine = layout(usual);
    const { size, rooms, seats, coffeeSpots } = webAppPreset;
    expect(mine).toMatchObject({ size, rooms, seats, coffeeSpots });
    // Lo que cuelga de la pared puede cambiar de sitio en ella.
    const standing = (p: PresetDef) => p.furniture.filter((f) => !f.onWall);
    const order = (p: PresetDef) =>
      [...standing(p), ...p.procedural].map((f) => JSON.stringify(f)).sort();
    expect(order(mine)).toEqual(order(webAppPreset));
    const byName = (p: PresetDef) => p.agents.map((a) => `${a.name} ${a.seat}`).sort();
    expect(byName(mine)).toEqual(byName(webAppPreset));
  });

  it('las salas son las que hay: ni cocina ni recepción si no están, y las añadidas salen', () => {
    const work = usual.filter((r) => r.kind !== 'kitchen' && r.kind !== 'reception');
    const without = layout(work);
    expect(without.rooms.map((r) => r.id)).toEqual(['front', 'back', 'db', 'auth', 'ci', 'sec']);
    expect(without.size).toEqual({ w: 20, h: 14 });
    expect(without.furniture.some((f) => f.model.startsWith('kitchen'))).toBe(false);
    expect(without.coffeeSpots).toEqual([]);

    const more = layout([...usual, room('otra', 'backend'), room('mas', 'backend')]);
    expect(more.rooms).toHaveLength(10);
    const color = (id: string) => more.rooms.find((r) => r.id === id)?.color;
    expect(color('otra')).toBe(color('back'));
    expect(more.seats.filter((s) => s.room === 'otra')).toHaveLength(2);
  });

  it('cada uno se sienta en su sala, aunque falten escritorios, y en el comedor no trabaja nadie', () => {
    const names = ['A', 'B', 'C', 'D', 'E'].map((n): [string, AgentRole] => [n, 'data']);
    const mine = layout([room('x', 'backend', names), room('k', 'kitchen', [['Z', 'devops']])]);
    const where = mine.agents.map((a) => mine.seats.find((s) => s.id === a.seat)?.room);
    expect(where).toEqual(['x', 'x', 'x', 'x', 'x', 'x']);
    expect(mine.furniture.filter((f) => f.model === 'chairDesk')).toHaveLength(6);
  });

  it('una sala que se ensancha no queda medio vacía', () => {
    for (const kind of ['infra', 'backend'] as const) {
      const work = (['ai', 'backend', 'testing', 'security', kind] as const).map((k, i) =>
        room(`s${i}`, k),
      );
      const plan = layout([...work, room('k', 'kitchen'), room('r', 'reception')]);
      const wide = plan.rooms.find((r) => r.id === 's4')!.rect;
      expect(wide.w).toBeGreaterThanOrEqual(13);
      const far = [...plan.furniture, ...plan.procedural].filter(
        (f) => f.room === 's4' && f.at.i >= wide.x + 7,
      );
      expect(far.length, kind).toBeGreaterThanOrEqual(3);
      expect(plan.lounge.some((l) => l.room === 's4')).toBe(true);
    }
  });

  it('con cualquier config válida: caben todos, no se pisan y se llega a todas partes', () => {
    const rooms = fc.uniqueArray(
      fc.record({
        id: fc.stringMatching(/^[a-z]{1,6}$/),
        kind: fc.constantFrom(...ROOM_KINDS),
        staff: fc.integer({ min: 0, max: 5 }),
      }),
      { maxLength: 12, selector: (r) => r.id },
    );
    fc.assert(
      fc.property(rooms, (list) => {
        // Como mucho, los que admite una oficina: aunque les toque a todos la misma sala, caben.
        let left: number = LIMITS.agentsPerOffice;
        const all = list.map((r) => {
          const length = Math.min(r.staff, left);
          left -= length;
          return room(
            r.id,
            r.kind,
            Array.from({ length }, (_, i) => [`${r.id}${i}`, 'data']),
          );
        });
        const p = layout(all);
        const grid = buildGrid(p);
        expect([p.size.w % 2, p.size.h % 2]).toEqual([0, 0]);
        expect(p.rooms.map((r) => r.id).sort()).toEqual(list.map((r) => r.id).sort());
        // Cada celda es de una sala o de un tabique, y de una sola sala.
        for (let i = 0; i < p.size.w; i++) {
          for (let j = 0; j < p.size.h; j++) {
            const owners = p.rooms.filter((r) => inRect({ i, j }, r.rect)).length;
            const wall = p.partitions.some((r) => inRect({ i, j }, r));
            if (list.length) expect(owners + Number(wall), `${i},${j}`).toBe(1);
          }
        }
        expect(p.agents).toHaveLength(all.reduce((n, r) => n + r.agents.length, 0));
        expect(new Set(p.agents.map((a) => a.seat)).size).toBe(p.agents.length);
        for (const f of [...p.furniture, ...p.procedural]) {
          const { rect } = p.rooms.find((r) => r.id === f.room)!;
          expect(inRect(f.at, rect), f.room).toBe(true);
          const end = { i: f.at.i + f.size.w - 1, j: f.at.j + f.size.d - 1 };
          expect(inRect(end, rect), f.room).toBe(true);
        }
        for (const f of p.furniture.filter((x) => x.onWall)) {
          const { i, j } = f.at;
          const edges = [i === 0, j === 0, i === p.size.w - 1, j === p.size.h - 1];
          expect(edges.filter(Boolean)).toHaveLength(1);
        }
        const go = (to: Cell) =>
          expect(findPath(grid, p.entrance, to), JSON.stringify(to)).not.toBeNull();
        for (const s of p.seats) go(s.at);
        for (const c of [...p.coffeeSpots, ...p.lounge.map((s) => s.at)]) go(c);
        for (const r of p.rooms) go(freeCells(grid, r.rect)[0]!);
      }),
    );
  });

  it('la oficina llena cabe en una sola sala, sea del tipo que sea', () => {
    const all = Array.from({ length: LIMITS.agentsPerOffice }, (_, i): [string, AgentRole] => [
      `a${i}`,
      'data',
    ]);
    for (const kind of ROOM_KINDS) {
      for (const p of [
        layout([room('x', kind, [...all])]),
        layout([room('x', kind, []), room('z', 'reception', [...all])]),
      ]) {
        expect(p.agents, kind).toHaveLength(LIMITS.agentsPerOffice);
        expect(new Set(p.agents.map((a) => a.seat)).size, kind).toBe(p.agents.length);
      }
    }
  });

  it('en una sala sin sitio nadie desaparece: se sienta donde pueda', () => {
    const items: RoomItem[] = [
      { kind: 'ping-pong', x: 4, z: 3, rot: 3 },
      { kind: 'mainframe', x: 3, z: 0, rot: 1 },
    ];
    const full = { ...room('x', 'frontend', [['a', 'data']]), items };
    const p = layout([full, room('z', 'reception', [])]);
    expect(p.agents.map((a) => a.id)).toEqual(['a']);
    const at = p.seats.find((s) => s.id === p.agents[0]!.seat)!.at;
    expect(findPath(buildGrid(p), p.entrance, at)).not.toBeNull();
  });

  it('los agentes pasean por una oficina de una sola sala sin atascarse', () => {
    const preset = layout([room('x', 'security', [['Osa', 'security']])]);
    const world = { grid: buildGrid(preset), preset, rng: createRng(7) };
    const agent = createAgent(preset.agents[0]!, preset, world);
    const states = new Set<string>();
    for (let t = 0; t < 60 * 60 * 10; t++) {
      stepAgent(agent, 1 / 60, world);
      states.add(agent.state);
    }
    expect([...states]).toEqual(expect.arrayContaining(['walking', 'idle']));
  });
});
