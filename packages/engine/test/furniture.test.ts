import { FURNITURE, MAX_ITEMS, ROOM_KINDS } from '@myzum/shared';
import type { RoomItem } from '@myzum/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import assets from '../presets/web-app.assets.json' with { type: 'json' };
import { CATALOG, checkItems, footprint, stand, USUAL_ITEMS } from '../src/core/furniture.ts';
import { findPath } from '../src/core/astar.ts';
import { layoutOffice } from '../src/core/layout.ts';
import type { OfficeRoom } from '../src/core/layout.ts';
import { buildGrid, freeCells, inRect } from '../src/core/preset.ts';
import { webAppPreset } from '../src/presets/index.ts';

const HERE = { x: 7, z: 7, w: 6, d: 6 };
const put = (kind: RoomItem['kind'], x: number, z: number, rot = 0): RoomItem => ({
  kind,
  x,
  z,
  rot,
});

describe('muebles (ADR 0044)', () => {
  it('solo usan modelos que el pipeline compila', () => {
    const modelsOf = (kinds: readonly RoomItem['kind'][]) =>
      kinds.flatMap((k) => CATALOG[k].pieces.flatMap((p) => p.model ?? []));
    const [usual, more] = [assets.furniture.models, assets.catalogue.models];
    const all = modelsOf(FURNITURE);
    expect(all.filter((m) => ![...usual, ...more].includes(m))).toEqual([]);
    // En el archivo aparte solo está lo que hace falta, y nada de una sala de serie está en él.
    expect(more.filter((m) => usual.includes(m) || !all.includes(m))).toEqual([]);
    const standard = Object.values(USUAL_ITEMS).flatMap((items) => items.map((i) => i.kind));
    expect(modelsOf(standard).filter((m) => !usual.includes(m))).toEqual([]);
  });

  it('girados siguen dentro de su huella, y cuatro giros los dejan como estaban', () => {
    for (const kind of FURNITURE) {
      for (let rot = 0; rot < 4; rot++) {
        const size = footprint({ kind, rot });
        const whole = { x: HERE.x + 1, z: HERE.z + 1, ...size };
        const { parts, seat, rest } = stand(put(kind, 1, 1, rot), HERE);
        for (const p of parts) {
          expect(inRect(p.at, whole), `${kind} ${rot}`).toBe(true);
          const end = { i: p.at.i + p.size.w - 1, j: p.at.j + p.size.d - 1 };
          expect(inRect(end, whole), `${kind} ${rot}`).toBe(true);
        }
        for (const s of [...rest, ...(seat ? [seat] : [])]) expect(inRect(s.at, whole)).toBe(true);
      }
      expect(stand(put(kind, 1, 1, 4), HERE)).toEqual(stand(put(kind, 1, 1), HERE));
    }
  });

  it('quien trabaja mira a su mesa, se ponga como se ponga', () => {
    const ahead = [
      { i: 0, j: 1 },
      { i: 1, j: 0 },
      { i: 0, j: -1 },
      { i: -1, j: 0 },
    ];
    for (let rot = 0; rot < 4; rot++) {
      const { parts, seat } = stand(put('desk', 1, 1, rot), HERE);
      const table = parts.find((p) => p.model === 'desk')!;
      const to = { i: seat!.at.i + ahead[seat!.facing]!.i, j: seat!.at.j + ahead[seat!.facing]!.j };
      const area = { x: table.at.i, z: table.at.j, w: table.size.w, d: table.size.d };
      expect(inRect(to, area), String(rot)).toBe(true);
    }
  });

  it('dice por qué uno no se puede poner', () => {
    const door = { i: HERE.x + 3, j: HERE.z - 1 };
    expect(
      checkItems(
        HERE,
        [door],
        [
          put('desk', 0, 0),
          put('plant', 0, 1),
          put('desk', 5, 0),
          put('plant', 3, 0),
          put('rug', 0, 0),
          put('plant', 5, 5),
        ],
      ),
    ).toEqual([null, 'taken', 'outside', 'blocks', null, null]);
    // El sitio de quien trabaja de pie también está ocupado.
    const upright = [put('standing', 0, 0), put('plant', 0, 1), put('plant', 1, 1)];
    expect(checkItems(HERE, [], upright)).toEqual([null, 'taken', null]);
    // Encerrar una esquina vacía no molesta; encerrar una silla, sí.
    const corner = [put('plant', 0, 1), put('plant', 1, 0)];
    expect(checkItems(HERE, [], corner)).toEqual([null, null]);
    const chair = [put('bench', 0, 0), put('plant', 2, 0), put('aquarium', 0, 1)];
    expect(checkItems(HERE, [], chair)).toEqual([null, null, 'blocks']);
  });

  it('las salas de serie se pueden poner enteras, con puertas en los cuatro lados', () => {
    for (const kind of ROOM_KINDS) {
      const w = kind === 'kitchen' ? 13 : 6;
      const room = { x: 7, z: 7, w, d: 6 };
      const doors = [
        { i: 6, j: 9 },
        { i: 7 + w, j: 9 },
        ...(w > 6 ? [10, 17] : [10]).flatMap((i) => [
          { i, j: 6 },
          { i, j: 13 },
        ]),
      ];
      const refused = checkItems(room, doors, USUAL_ITEMS[kind]);
      expect(
        USUAL_ITEMS[kind].filter((_, i) => refused[i] !== null),
        kind,
      ).toEqual([]);
    }
  });

  it('con muebles al azar se sigue llegando a todas partes', () => {
    const item = fc.record({
      kind: fc.constantFrom(...FURNITURE),
      x: fc.integer({ min: 0, max: 14 }),
      z: fc.integer({ min: 0, max: 7 }),
      rot: fc.integer({ min: 0, max: 3 }),
    });
    const rooms = fc.array(
      fc.record({
        kind: fc.constantFrom(...ROOM_KINDS),
        items: fc.option(fc.array(item, { maxLength: MAX_ITEMS }), { nil: undefined }),
      }),
      { minLength: 1, maxLength: 8 },
    );
    fc.assert(
      fc.property(rooms, (list) => {
        const all = list.map((r, i): OfficeRoom => ({
          ...r,
          id: `r${i}`,
          name: { es: 'x' },
          agents: [{ id: `a${i}`, name: 'A', role: 'data' }],
        }));
        const { preset } = layoutOffice(webAppPreset, all);
        const grid = buildGrid(preset);
        const go = (at: { i: number; j: number }) =>
          expect(findPath(grid, preset.entrance, at), JSON.stringify(at)).not.toBeNull();
        for (const s of [...preset.seats, ...preset.lounge]) go(s.at);
        for (const c of preset.coffeeSpots) go(c);
        for (const r of preset.rooms) for (const c of freeCells(grid, r.rect)) go(c);
        expect(preset.agents).toHaveLength(list.length);
      }),
      { numRuns: 60 },
    );
  });
});
