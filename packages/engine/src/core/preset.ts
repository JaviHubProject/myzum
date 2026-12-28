import type { AgentLook, AgentRole, LocalizedText, PresetId, RoomKind } from '@myzum/shared';
import { Grid } from './grid.ts';
import type { Cell, CellRect } from './grid.ts';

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

/** Lo que se enciende o se mueve con la actividad. */
export type MachineKind = 'rack' | 'belt' | 'vault' | 'beacon';
/** Muebles hechos por código: los del comedor y la recepción. */
export type FixtureKind =
  | 'round'
  | 'table'
  | 'chair'
  | 'bench'
  | 'vending'
  | 'green'
  | 'palm'
  | 'rug'
  | 'counter'
  | 'board'
  | 'arcade'
  | 'pingpong'
  | 'aquarium'
  | 'standing'
  | 'printer'
  | 'podium'
  | 'mainframe'
  | 'holo'
  | 'dish'
  | 'arm'
  | 'maker'
  | 'drone'
  | 'videowall'
  | 'water'
  | 'beanbag'
  | 'foosball'
  | 'pool'
  | 'treadmill'
  | 'bike'
  | 'telescope'
  | 'hedge'
  | 'tree'
  | 'flowers'
  | 'bonsai'
  | 'bamboo'
  | 'neon'
  | 'lockers'
  | 'partition'
  | 'dragonfly'
  | 'teddy'
  | 'trophy'
  | 'globe'
  | 'clock'
  | 'flag'
  | 'fountain'
  | 'sculpture';
export type ProceduralKind = MachineKind | FixtureKind;

export interface ProceduralDef {
  kind: ProceduralKind;
  room: string;
  at: Cell;
  size: { w: number; d: number };
  rot: Quarter;
  /** Se puede pasar por encima, o sentarse: una alfombra, una silla. */
  soft?: boolean;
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
  /** Donde se sienta quien no está trabajando: el comedor y la espera de la recepción. */
  lounge: SeatDef[];
  /** Rincones que han quedado encerrados entre muebles: nadie pasa por ahí. */
  sealed?: Cell[];
  /** Celdas delante de la cafetera. */
  coffeeSpots: Cell[];
  /** Por dónde entran los visitantes a la recepción. */
  entrance: Cell;
  agents: AgentDef[];
  /** Quien viene de visita: no sale de la recepción. */
  guests?: AgentDef[];
}

/** Todos los que se dibujan: quienes trabajan y quien está de visita. */
export const peopleOf = (p: PresetDef): AgentDef[] => [...p.agents, ...(p.guests ?? [])];

/** Zonas comunes: aquí no trabaja nadie. */
export const isCommon = (kind: RoomKind): boolean => kind === 'kitchen' || kind === 'reception';

/** Rejilla de navegación del preset: tabiques bloqueados salvo puertas, muebles que bloquean. */
export function buildGrid(preset: PresetDef): Grid {
  const grid = new Grid(preset.size.w, preset.size.h);
  for (const p of preset.partitions) grid.blockRect(p);
  for (const d of preset.doors) grid.setBlocked(d.i, d.j, false);
  for (const f of preset.furniture) {
    if (f.blocks && !f.onTop) grid.blockRect({ x: f.at.i, z: f.at.j, w: f.size.w, d: f.size.d });
  }
  for (const p of preset.procedural) {
    if (p.soft) continue;
    grid.blockRect({ x: p.at.i, z: p.at.j, w: p.size.w, d: p.size.d });
  }
  for (const { i, j } of preset.sealed ?? []) grid.setBlocked(i, j);
  return grid;
}

export function inRect(c: Cell, r: CellRect): boolean {
  return c.i >= r.x && c.i < r.x + r.w && c.j >= r.z && c.j < r.z + r.d;
}

export function roomAt(preset: PresetDef, c: Cell): RoomDef | undefined {
  return preset.rooms.find((r) => inRect(c, r.rect));
}

/** Celdas libres de una sala . */
export function freeCells(grid: Grid, rect: CellRect): Cell[] {
  const out: Cell[] = [];
  for (let j = rect.z; j < rect.z + rect.d; j++) {
    for (let i = rect.x; i < rect.x + rect.w; i++) if (!grid.isBlocked(i, j)) out.push({ i, j });
  }
  return out;
}
