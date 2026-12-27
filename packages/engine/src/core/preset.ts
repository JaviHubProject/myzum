import type { AgentLook, AgentRole, LocalizedText, PresetId, RoomKind } from '@myzum/shared';
import { Grid } from './grid.ts';
import type { Cell, CellRect } from './grid.ts';
import type { Rng } from './rng.ts';

/** Rotación en pasos de 90°: 0 = mira a +z (hacia la cámara), 1 = +x, 2 = −z, 3 = −x. */
export type Quarter = 0 | 1 | 2 | 3;

export interface RoomDef {
  id: string;
  kind: RoomKind;
  name: LocalizedText;
  /** Interior de la sala (celdas transitables salvo muebles). */
  rect: CellRect;
  /** Color del suelo. */
  color: string;
}

export interface FurnitureDef {
  /** Id de modelo de Kenney (debe existir en `<preset>.assets.json`). */
  model: string;
  room: string;
  at: Cell;
  rot: Quarter;
  /** Huella en celdas (antes de rotar se considera w×d tal cual: el preset la da ya girada). */
  size: { w: number; d: number };
  /** Si ocupa la celda para el pathfinding (una alfombra no, un escritorio sí). */
  blocks: boolean;
  /** Va encima de otro mueble (monitor sobre escritorio): solo decoración. */
  onTop?: boolean;
  /**
   * Colgado de la pared exterior más cercana a su celda. Se oculta con ella: si no, al girar la
   * vista quedaría flotando.
   */
  onWall?: boolean;
  /** Ajuste visual en celdas. No cambia la huella ni el pathfinding. */
  offset?: { x: number; z: number };
}

export type ProceduralKind = 'rack' | 'belt' | 'vault' | 'beacon';

export interface ProceduralDef {
  kind: ProceduralKind;
  room: string;
  at: Cell;
  size: { w: number; d: number };
  rot: Quarter;
}

export interface SeatDef {
  id: string;
  room: string;
  /** Celda de la silla (transitable: el agente se sienta en ella). */
  at: Cell;
  /** Hacia dónde mira al sentarse (hacia su escritorio). */
  facing: Quarter;
}

export interface AgentDef {
  id: string;
  role: AgentRole;
  name: string;
  seat: string;
  /** Personaje elegido por el dueño. */
  look?: AgentLook | undefined;
}

export interface PresetDef {
  id: PresetId;
  size: { w: number; h: number };
  rooms: RoomDef[];
  /** Tabiques bajos con cristal (celdas bloqueadas) y las puertas que los atraviesan. */
  partitions: CellRect[];
  doors: Cell[];
  furniture: FurnitureDef[];
  procedural: ProceduralDef[];
  seats: SeatDef[];
  /** Celdas delante de la cafetera. */
  coffeeSpots: Cell[];
  /** Por dónde entran los visitantes a la recepción. */
  entrance: Cell;
  agents: AgentDef[];
}

/** Rejilla de navegación del preset: tabiques bloqueados salvo puertas, muebles que bloquean. */
export function buildGrid(preset: PresetDef): Grid {
  const grid = new Grid(preset.size.w, preset.size.h);
  for (const p of preset.partitions) grid.blockRect(p);
  for (const d of preset.doors) grid.setBlocked(d.i, d.j, false);
  for (const f of preset.furniture) {
    if (f.blocks && !f.onTop) grid.blockRect({ x: f.at.i, z: f.at.j, w: f.size.w, d: f.size.d });
  }
  for (const p of preset.procedural) {
    grid.blockRect({ x: p.at.i, z: p.at.j, w: p.size.w, d: p.size.d });
  }
  return grid;
}

export function inRect(c: Cell, r: CellRect): boolean {
  return c.i >= r.x && c.i < r.x + r.w && c.j >= r.z && c.j < r.z + r.d;
}

export function roomAt(preset: PresetDef, c: Cell): RoomDef | undefined {
  return preset.rooms.find((r) => inRect(c, r.rect));
}

export function roomOfKind(preset: PresetDef, kind: RoomKind): RoomDef | undefined {
  return preset.rooms.find((r) => r.kind === kind);
}

/** Celdas libres de una sala (para pasear o para que los visitantes se repartan). */
export function freeCells(grid: Grid, rect: CellRect): Cell[] {
  const out: Cell[] = [];
  for (let j = rect.z; j < rect.z + rect.d; j++) {
    for (let i = rect.x; i < rect.x + rect.w; i++) if (!grid.isBlocked(i, j)) out.push({ i, j });
  }
  return out;
}

export function randomFreeCell(grid: Grid, rect: CellRect, rng: Rng): Cell | undefined {
  const cells = freeCells(grid, rect);
  return cells.length ? rng.pick(cells) : undefined;
}

/**
 * Punto de trabajo de una sala: la celda libre más cercana a su centro. Determinista, para
 * que los tests y todos los visitantes vean al agente ir al mismo sitio.
 */
export function workSpot(grid: Grid, preset: PresetDef, kind: RoomKind): Cell | undefined {
  const room = roomOfKind(preset, kind);
  if (!room) return undefined;
  const cx = room.rect.x + room.rect.w / 2;
  const cz = room.rect.z + room.rect.d / 2;
  const dist = (c: Cell) => Math.hypot(c.i + 0.5 - cx, c.j + 0.5 - cz);
  return freeCells(grid, room.rect).sort((a, b) => dist(a) - dist(b) || a.j - b.j || a.i - b.i)[0];
}
