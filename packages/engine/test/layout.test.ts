import type { AgentRole, RoomKind } from '@myzum/shared';
import { ROOM_KINDS } from '@myzum/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createAgent, stepAgent } from '../src/core/agent.ts';
import { layoutOffice } from '../src/core/layout.ts';
import type { OfficeRoom } from '../src/core/layout.ts';
import { buildGrid } from '../src/core/preset.ts';
import { createRng } from '../src/core/rng.ts';
import { webAppPreset } from '../src/presets/index.ts';

const room = (id: string, kind: RoomKind, agents: [string, AgentRole][] = []): OfficeRoom => ({
  id,
  kind,
  name: { es: `Sala ${id}` },
  agents: agents.map(([name, role]) => ({ id: name.toLowerCase(), name, role })),
});
const slotOf = (rooms: OfficeRoom[], id: string) =>
  [...layoutOffice(webAppPreset, rooms).slots].find(([, r]) => r.id === id)?.[0];

describe('layoutOffice', () => {
  it('cada sala va al hueco de su tipo, con su nombre, y el resto queda vacío', () => {
    const { preset, empty } = layoutOffice(webAppPreset, [
      room('mia', 'cicd', [['Ada', 'devops']]),
      room('datos', 'database'),
    ]);
    expect(preset.rooms.find((r) => r.id === 'ci')?.name.es).toBe('Sala mia');
    expect([...empty].sort()).toEqual(['auth', 'back', 'front', 'sec']);
    expect(preset.furniture.some((f) => empty.has(f.room))).toBe(false);
    expect(preset.agents).toEqual([{ id: 'ada', role: 'devops', name: 'Ada', seat: 'ci-1' }]);
  });

  it('dos salas del mismo tipo: la segunda ocupa otro hueco con su color', () => {
    const rooms = [room('a', 'backend'), room('b', 'backend')];
    const { preset } = layoutOffice(webAppPreset, rooms);
    expect([slotOf(rooms, 'a'), slotOf(rooms, 'b')]).toEqual(['back', 'front']);
    const color = (id: string) => preset.rooms.find((r) => r.id === id)?.color;
    expect(color('front')).toBe(color('back'));
  });

  it('nunca pone una sala de trabajo en la cocina ni en la recepción', () => {
    const rooms = Array.from({ length: 12 }, (_, i) => room(`r${i}`, 'backend'));
    const { slots } = layoutOffice(webAppPreset, rooms);
    expect(slots.size).toBe(6);
    expect(slots.has('kitchen') || slots.has('reception')).toBe(false);
  });

  it('con cualquier config válida: sin sillas repetidas y nadie en una sala vacía', () => {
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
        const all = list.map((r) =>
          room(
            r.id,
            r.kind,
            Array.from({ length: r.staff }, (_, i) => [`${r.id}${i}`, 'data']),
          ),
        );
        const { preset, empty } = layoutOffice(webAppPreset, all);
        const seats = preset.agents.map((a) => a.seat);
        expect(new Set(seats).size).toBe(seats.length);
        for (const s of seats) {
          expect(empty.has(preset.seats.find((x) => x.id === s)!.room)).toBe(false);
        }
      }),
    );
  });

  it('los agentes pasean por una oficina con salas vacías sin atascarse', () => {
    const { preset } = layoutOffice(webAppPreset, [room('x', 'security', [['Osa', 'security']])]);
    const world = { grid: buildGrid(preset), preset, rng: createRng(7) };
    const agent = createAgent(preset.agents[0]!, preset, world);
    const states = new Set<string>();
    for (let t = 0; t < 60 * 60 * 10; t++) {
      stepAgent(agent, 1 / 60, world);
      states.add(agent.state);
    }
    expect([...states]).toEqual(expect.arrayContaining(['seated', 'walking', 'idle']));
  });
});
