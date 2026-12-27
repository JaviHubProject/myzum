import { describe, expect, it } from 'vitest';
import { ROOM_KINDS } from '@myzum/shared';
import { buildGrid, findPath, freeCells, inRect, roomAt, workSpot } from '../src/core/index.ts';
import type { Cell } from '../src/core/index.ts';
import { PRESETS, webAppPreset } from '../src/presets/index.ts';

import assets from '../presets/web-app.assets.json' with { type: 'json' };

describe.each(Object.values(PRESETS).map((p) => [p!.id, p!] as const))(
  'preset %s',
  (_id, preset) => {
    const grid = buildGrid(preset);
    const reach = (from: Cell, to: Cell) => findPath(grid, from, to) !== null;

    it('solo usa modelos que el pipeline de assets genera', () => {
      const available = new Set(assets.furniture.models);
      const missing = preset.furniture.map((f) => f.model).filter((m) => !available.has(m));
      expect(missing).toEqual([]);
    });

    it('las salas no se solapan y todo mueble está dentro de su sala', () => {
      for (const a of preset.rooms)
        for (const b of preset.rooms) {
          if (a === b) continue;
          const overlap =
            a.rect.x < b.rect.x + b.rect.w &&
            b.rect.x < a.rect.x + a.rect.w &&
            a.rect.z < b.rect.z + b.rect.d &&
            b.rect.z < a.rect.z + a.rect.d;
          expect(overlap, `${a.id} solapa ${b.id}`).toBe(false);
        }
      for (const f of [...preset.furniture, ...preset.procedural]) {
        const room = preset.rooms.find((r) => r.id === f.room)!;
        expect(room, f.room).toBeDefined();
        for (let dj = 0; dj < f.size.d; dj++)
          for (let di = 0; di < f.size.w; di++) {
            const c = { i: f.at.i + di, j: f.at.j + dj };
            expect(
              inRect(c, room.rect),
              `${'model' in f ? f.model : f.kind} fuera de ${room.id}`,
            ).toBe(true);
          }
      }
    });

    it('lo que cuelga de una pared está junto a una exterior y no estorba', () => {
      for (const f of preset.furniture.filter((x) => x.onWall)) {
        const { i, j } = f.at;
        const edges = [i === 0, j === 0, i === preset.size.w - 1, j === preset.size.h - 1];
        expect(edges.filter(Boolean), f.model).toHaveLength(1);
        expect(f.blocks).toBe(false);
      }
    });

    it('las puertas están en tabiques y quedan libres', () => {
      for (const d of preset.doors) {
        expect(roomAt(preset, d), `puerta ${d.i},${d.j} dentro de una sala`).toBeUndefined();
        expect(grid.isBlocked(d.i, d.j)).toBe(false);
      }
    });

    it('asientos libres, únicos y asignados a agentes que existen', () => {
      const ids = preset.seats.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const s of preset.seats) expect(grid.isBlocked(s.at.i, s.at.j)).toBe(false);
      for (const a of preset.agents) expect(ids).toContain(a.seat);
      expect(new Set(preset.agents.map((a) => a.seat)).size).toBe(preset.agents.length);
    });

    it('desde la entrada se llega a todos los asientos, la cafetera y cada sala', () => {
      for (const s of preset.seats) expect(reach(preset.entrance, s.at), s.id).toBe(true);
      for (const c of preset.coffeeSpots) expect(reach(preset.entrance, c)).toBe(true);
      for (const room of preset.rooms) {
        const cells = freeCells(grid, room.rect);
        expect(cells.length, room.id).toBeGreaterThan(0);
        expect(reach(preset.entrance, cells[0]!), room.id).toBe(true);
      }
    });

    it('hay punto de trabajo alcanzable en cada tipo de sala del preset', () => {
      for (const kind of ROOM_KINDS) {
        if (!preset.rooms.some((r) => r.kind === kind)) continue;
        const spot = workSpot(grid, preset, kind);
        expect(spot, kind).toBeDefined();
        expect(reach(preset.entrance, spot!), kind).toBe(true);
      }
    });
  },
);

describe('web-app', () => {
  it('tiene sitio para los 20 visitantes visibles en la recepción', () => {
    const grid = buildGrid(webAppPreset);
    const reception = webAppPreset.rooms.find((r) => r.kind === 'reception')!;
    expect(freeCells(grid, reception.rect).length).toBeGreaterThanOrEqual(20);
  });
});
