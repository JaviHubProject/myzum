import type {
  AgentLook,
  AgentRole,
  FurnitureKind,
  LocalizedText,
  RoomItem,
  RoomKind,
} from '@myzum/shared';
import {
  checkItems,
  entriesOf,
  footprint,
  stand,
  USUAL_ITEMS,
  usualItems,
  walkable,
} from './furniture.ts';
import type { CellRect } from './grid.ts';
import { buildGrid, freeCells, isCommon } from './preset.ts';
import type { AgentDef, FurnitureDef, PresetDef, RoomDef, SeatDef } from './preset.ts';

/** Una sala tal y como la cuenta el proyecto: con su nombre y con quién trabaja en ella. */
export interface OfficeRoom {
  id: string;
  kind: RoomKind;
  name: LocalizedText;
  /** Muebles colocados a mano. Si faltan, los de la muestra. */
  items?: readonly RoomItem[] | undefined;
  agents: readonly {
    id: string;
    name: string;
    role: AgentRole;
    look?: AgentLook | undefined;
  }[];
}

export interface OfficeLayout {
  /** Una planta hecha a medida: las salas del proyecto, con sus ids, y sus agentes. */
  preset: PresetDef;
}

/** Lado de una sala y grosor del tabique, en celdas. Una sala doble ocupa dos lados y su tabique. */
const SIDE = 6;
const STEP = SIDE + 1;
/** Dónde se abre la puerta en cada tabique, desde la esquina de la sala. */
const DOOR = { across: 2, down: 3 } as const;

interface Placed {
  room: OfficeRoom;
  /** La sala del preset de la que copia muebles y color. */
  model: RoomDef;
  rect: CellRect;
}

/**
 * Monta la planta con las salas que tenga el proyecto, ni una más ni una menos (ADR 0041). El preset
 * hace de muestrario: de él sale cómo es una sala de cada tipo.
 *
 * Las salas se ponen en filas, lo más cuadrado posible, y la última de cada fila se ensancha hasta el
 * final: no quedan huecos.
 */
export function layoutOffice(
  preset: PresetDef,
  rooms: readonly OfficeRoom[],
  guests: readonly AgentDef[] = [],
): OfficeLayout {
  const { size, placed } = place(preset, staffed(rooms));
  const plan: PresetDef = {
    id: preset.id,
    size,
    rooms: placed.map(({ room, model, rect }) => ({
      id: room.id,
      kind: room.kind,
      name: room.name,
      rect,
      color: model.color,
    })),
    ...split(size, placed),
    furniture: [],
    procedural: [],
    seats: [],
    lounge: [],
    coffeeSpots: [],
    entrance: { i: 0, j: 0 },
    agents: [],
  };
  for (const p of placed) furnish(plan, preset, p);
  const last = plan.rooms.find((r) => r.kind === 'reception') ?? plan.rooms.at(-1);
  plan.entrance = (last && freeCells(buildGrid(plan), last.rect).at(-1)) ?? plan.entrance;
  for (const p of placed) seat(plan, p);
  if (guests.length) plan.guests = [...guests];
  return { preset: plan };
}

/** En las zonas comunes no trabaja nadie: quien esté apuntado a una va a la sala con menos gente. */
function staffed(rooms: readonly OfficeRoom[]): OfficeRoom[] {
  const work = rooms.filter((r) => !isCommon(r.kind));
  if (!work.length) return [...rooms];
  const out = new Map(work.map((r) => [r.id, [...r.agents]]));
  for (const a of rooms.filter((r) => isCommon(r.kind)).flatMap((r) => r.agents)) {
    const [quiet] = [...out.values()].sort((x, y) => x.length - y.length);
    quiet?.push(a);
  }
  return rooms.map((r) => ({ ...r, agents: out.get(r.id) ?? [] }));
}

/** Color de las salas que no están en la muestra. Sus muebles son los de serie de su tipo (ADR 0048). */
const EXTRA_COLORS: Partial<Record<RoomKind, string>> = {
  testing: '#4f9d5d',
  infra: '#4a6a8f',
  mobile: '#d0689b',
  design: '#e08a5b',
  docs: '#b59a6a',
  ai: '#6a5acd',
};
const plainRoom = (kind: RoomKind, color: string): RoomDef => ({
  ...{ id: `@${kind}`, kind, name: { es: kind }, color },
  rect: { x: 0, z: 0, w: SIDE, d: SIDE },
});

function place(preset: PresetDef, rooms: readonly OfficeRoom[]) {
  const modelOf = (kind: RoomKind) => {
    const color = EXTRA_COLORS[kind];
    return color ? plainRoom(kind, color) : preset.rooms.find((r) => r.kind === kind);
  };
  const wide = (r: RoomDef) => (r.rect.w > SIDE ? 2 : 1);
  const all = [...rooms]
    .sort((a, b) => Number(isCommon(a.kind)) - Number(isCommon(b.kind)))
    .flatMap((room) => {
      const model = modelOf(room.kind) ?? preset.rooms[0];
      return model ? [{ room, model }] : [];
    });
  const cells = all.reduce((n, r) => n + wide(r.model), 0);
  const columns = Math.max(1, Math.ceil(Math.sqrt(cells)), ...all.map((r) => wide(r.model)));

  const rows: (typeof all)[] = [];
  let room = 0;
  for (const next of all) {
    const w = wide(next.model);
    if (w > room) {
      rows.push([]);
      room = columns;
    }
    rows.at(-1)?.push(next);
    room -= w;
  }
  // Medidas pares: las paredes son de una pieza por cada dos celdas.
  const even = (n: number) => n + (n % 2);
  const size = {
    w: even(columns * STEP - 1),
    h: even(Math.max(1, rows.length) * STEP - 1),
  };
  const placed: Placed[] = rows.flatMap((row, r) => {
    let x = 0;
    const z = r * STEP;
    const d = r === rows.length - 1 ? size.h - z : SIDE;
    return row.map(({ room, model }, k) => {
      const w = k === row.length - 1 ? size.w - x : model.rect.w;
      const rect = { x, z, w, d };
      x += w + 1;
      return { room, model, rect };
    });
  });
  return { size, placed };
}

/** Tabiques entre salas, y una puerta en cada tramo: se llega a todas desde cualquiera. */
function split(
  size: PresetDef['size'],
  placed: readonly Placed[],
): Pick<PresetDef, 'partitions' | 'doors'> {
  const partitions: PresetDef['partitions'] = [];
  const doors: PresetDef['doors'] = [];
  for (const { rect } of placed) {
    const { x, z, w, d } = rect;
    if (x > 0) {
      // Llega hasta los tabiques de arriba y de abajo.
      const from = Math.max(0, z - 1);
      const to = Math.min(size.h, z + d + 1);
      partitions.push({ x: x - 1, z: from, w: 1, d: to - from });
      doors.push({ i: x - 1, j: z + DOOR.across });
    }
    if (z > 0) {
      if (x === 0) partitions.push({ x: 0, z: z - 1, w: size.w, d: 1 });
      for (let i = x + DOOR.down; i < x + w; i += STEP) doors.push({ i, j: z - 1 });
    }
  }
  return { partitions, doors };
}

/** Lleva los muebles de la muestra a su sala. Lo que estaba en una esquina sigue en la esquina. */
function furnish(plan: PresetDef, from: PresetDef, { room, model, rect }: Placed): void {
  const items =
    room.items ?? (model.id.startsWith('@') ? usualItems(room.kind, rect.w) : undefined);
  if (items) return arrange(plan, { ...room, items }, rect);
  const base = model.rect;
  // En una sala doble, lo del lado derecho es un conjunto (mesa y bancos) y se mueve junto.
  const right = base.w - (base.w > SIDE ? 3 : 1);
  const move = (at: { i: number; j: number }, size = { w: 1, d: 1 }) => {
    const [i, j] = [at.i - base.x, at.j - base.z];
    return {
      i: rect.x + i + (i + size.w - 1 >= right ? rect.w - base.w : 0),
      j: rect.z + j + (j + size.d === base.d ? rect.d - base.d : 0),
    };
  };
  const mine = <T extends { room: string }>(items: readonly T[]) =>
    items.filter((f) => f.room === model.id);
  for (const f of mine(from.furniture)) {
    const at = f.onWall ? hang(rect, plan.size) : move(f.at, f.size);
    if (at) plan.furniture.push({ ...f, room: room.id, at });
  }
  for (const p of mine(from.procedural)) {
    plan.procedural.push({ ...p, room: room.id, at: move(p.at, p.size) });
  }
  mine(from.seats).forEach((s, k) => {
    plan.seats.push({ ...s, id: `${room.id}-${k + 1}`, room: room.id, at: move(s.at) });
  });
  for (const s of mine(from.lounge)) {
    const at = move(s.at);
    plan.lounge.push({ ...s, id: `${room.id}-${s.id}`, room: room.id, at });
  }
  const more = usualItems(room.kind, rect.w).slice(USUAL_ITEMS[room.kind].length);
  if (more.length) arrange(plan, { ...room, items: more }, rect);
  const makesCoffee = from.coffeeSpots.filter((c) => inside(c, base));
  plan.coffeeSpots.push(...makesCoffee.map((c) => move(c)));
}

/** Un mueble solo, sobre un trozo de suelo: para hacerle la foto del catálogo. */
export function showcase(kind: FurnitureKind, color: string): PresetDef {
  const { w, d } = footprint({ kind, rot: 0 });
  const rect = { x: 0, z: 0, w: w + 2, d: d + 2 };
  const name = { es: kind };
  const plan: PresetDef = {
    ...{ id: 'web-app', size: { w: rect.w, h: rect.d }, partitions: [], doors: [] },
    ...{ furniture: [], procedural: [], seats: [], lounge: [], coffeeSpots: [], agents: [] },
    rooms: [{ id: kind, kind: 'backend', name, rect, color }],
    entrance: { i: 0, j: 0 },
  };
  const items = [{ kind, x: 1, z: 1, rot: 0 }];
  arrange(plan, { id: kind, kind: 'backend', name, items, agents: [] }, rect);
  return plan;
}

/** Los muebles colocados a mano. El que no quepa, con la planta de ahora, no se dibuja. */
function arrange(plan: PresetDef, room: OfficeRoom, rect: CellRect): void {
  const items = room.items ?? [];
  const refused = checkItems(rect, plan.doors, items);
  let desks = 0;
  const coffees: { i: number; j: number }[] = [];
  items.forEach((item, n) => {
    if (refused[n] !== null) return;
    const { parts, seat: chair, rest, coffee } = stand(item, rect);
    for (const { model, fixture, at, size, rot, soft, onTop, offset } of parts) {
      const common = { room: room.id, at, size, rot };
      if (model) {
        const extra = { ...(onTop && { onTop }), ...(offset && { offset }) };
        plan.furniture.push({ ...common, model, blocks: !soft && !onTop, ...extra });
      } else if (fixture) {
        plan.procedural.push({ ...common, kind: fixture, ...(soft && { soft }) });
      }
    }
    if (chair) plan.seats.push({ id: `${room.id}-${++desks}`, room: room.id, ...chair });
    rest.forEach((s, k) =>
      plan.lounge.push({ id: `${room.id}-rest-${n}-${k}`, room: room.id, ...s }),
    );
    coffees.push(...coffee.filter((c) => inside(c, rect)));
  });
  const cells = freeCells(buildGrid(plan), rect);
  const free = new Set(cells.map((c) => `${c.i},${c.j}`));
  const solid = new Set<string>();
  for (let i = rect.x; i < rect.x + rect.w; i++) {
    for (let j = rect.z; j < rect.z + rect.d; j++)
      if (!free.has(`${i},${j}`)) solid.add(`${i},${j}`);
  }
  const reached = walkable(rect, entriesOf(rect, plan.doors), solid);
  const isReached = (c: { i: number; j: number }) => reached.has(`${c.i},${c.j}`);
  (plan.sealed ??= []).push(...cells.filter((c) => !isReached(c)));
  plan.coffeeSpots.push(...coffees.filter(isReached));
}

const inside = (c: { i: number; j: number }, r: CellRect) =>
  c.i >= r.x && c.i < r.x + r.w && c.j >= r.z && c.j < r.z + r.d;

/** Sitio en una pared exterior de la sala, lejos de las esquinas. Una sala interior no tiene. */
function hang(r: CellRect, size: PresetDef['size']): { i: number; j: number } | null {
  if (r.x + r.w === size.w) return { i: size.w - 1, j: r.z + 4 };
  if (r.x === 0) return { i: 0, j: r.z + 4 };
  if (r.z === 0) return { i: r.x + 4, j: 0 };
  if (r.z + r.d === size.h) return { i: r.x + 4, j: size.h - 1 };
  return null;
}

/** Cada uno en su sala: primero en los escritorios y, si no quedan, en una silla más. */
function seat(plan: PresetDef, { room, rect }: Placed): void {
  const own = plan.seats.filter((s) => s.room === room.id);
  const missing = room.agents.length - own.length;
  if (missing > 0) own.push(...chairs(plan, room.id, rect, own).slice(0, missing));
  room.agents.forEach((a, k) => {
    const at = own[k];
    if (!at) return;
    const agent: AgentDef = { id: a.id, role: a.role, name: a.name, seat: at.id, look: a.look };
    plan.agents.push(agent);
  });
  // Una silla de más solo se pone si alguien la usa.
  const extra = own.filter((s) => !plan.seats.includes(s));
  plan.seats.push(...extra);
  plan.furniture.push(
    ...extra.map((s): FurnitureDef => ({
      model: 'chairDesk',
      room: room.id,
      at: s.at,
      rot: 0,
      size: { w: 1, d: 1 },
      blocks: false,
    })),
  );
}

/**
 * Sitios libres para más sillas, del mejor al peor: salteados y dejando paso, el resto de la sala y, si
 * está llena de muebles, donde se pueda. Nadie se queda fuera de la oficina por falta de silla.
 */
function chairs(plan: PresetDef, id: string, rect: CellRect, own: readonly SeatDef[]): SeatDef[] {
  const near = (c: { i: number; j: number }) =>
    plan.doors.some((d) => Math.abs(d.i - c.i) + Math.abs(d.j - c.j) === 1);
  const grid = buildGrid(plan);
  const taken = new Set([...plan.seats, ...own].map((s) => `${s.at.i},${s.at.j}`));
  const freeIn = (r: CellRect) => freeCells(grid, r).filter((c) => !taken.has(`${c.i},${c.j}`));
  const here = freeIn(rect);
  const apart = (c: { i: number; j: number }) =>
    (c.i - rect.x) % 2 === 1 && (c.j - rect.z) % 2 === 0;
  const roomy = here.filter((c) => c.j >= rect.z + 2 && !near(c));
  const elsewhere = plan.rooms.filter((r) => r.id !== id).flatMap((r) => freeIn(r.rect));
  const all = [
    ...roomy.filter(apart),
    ...roomy.filter((c) => !apart(c)),
    ...here.filter((c) => !roomy.includes(c)),
    ...elsewhere,
  ];
  return all.map((at, k) => ({ id: `${id}-${own.length + k + 1}`, room: id, at, facing: 0 }));
}
