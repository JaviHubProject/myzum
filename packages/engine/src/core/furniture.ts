import type { FurnitureKind, RoomItem, RoomKind } from '@myzum/shared';
import type { Cell, CellRect } from './grid.ts';
import type { ProceduralKind, Quarter } from './preset.ts';

/** Una pieza de un mueble, en su sitio cuando mira al frente (+z). */
interface Piece {
  /** Un modelo del preset o, si no, algo hecho por código. */
  model?: string;
  fixture?: ProceduralKind;
  at?: Cell;
  size?: { w: number; d: number };
  rot?: Quarter;
  onTop?: boolean;
  /** Se puede pisar: una silla, una alfombra. */
  soft?: boolean;
  offset?: { x: number; z: number };
}
export interface Furniture {
  w: number;
  d: number;
  pieces: readonly Piece[];
  /** Dónde se sienta quien trabaja, mirando al fondo. */
  seat?: Cell;
  /** Dónde se sienta quien descansa, y hacia dónde mira. */
  rest?: readonly { at: Cell; facing: Quarter }[];
  /** Se queda donde está: no se le puede dar la vuelta. */
  fixed?: true;
  /** No ocupa sitio: todo lo demás va encima. */
  flat?: true;
}

const one = (model: string): Furniture => ({ w: 1, d: 1, pieces: [{ model }] });
const made = (fixture: ProceduralKind, w = 1, d = 1): Furniture => ({
  w,
  d,
  pieces: [{ fixture, size: { w, d } }],
});
const desk = (screen: string): Furniture => ({
  w: 2,
  d: 2,
  seat: { i: 0, j: 1 },
  pieces: [
    // El mueble es más corto que su huella: se centra delante de la silla.
    { model: 'desk', size: { w: 2, d: 1 }, offset: { x: -0.5, z: 0 } },
    { model: screen, onTop: true, offset: { x: 0, z: -0.16 } },
    { model: 'computerKeyboard', onTop: true, offset: { x: 0, z: 0.2 } },
    { model: 'chairDesk', at: { i: 0, j: 1 }, rot: 2, soft: true },
  ],
});
const rug = (piece: Piece, w: number, d: number): Furniture => ({
  w,
  d,
  flat: true,
  pieces: [{ ...piece, size: { w, d }, soft: true }],
});
const AROUND = [
  { at: { i: 0, j: 1 }, facing: 1 },
  { at: { i: 2, j: 1 }, facing: 3 },
  { at: { i: 1, j: 0 }, facing: 0 },
  { at: { i: 1, j: 2 }, facing: 2 },
] as const;

export const CATALOG: Record<FurnitureKind, Furniture> = {
  desk: desk('computerScreen'),
  laptop: desk('laptop'),
  rack: made('rack'),
  belt: { ...made('belt', 3, 1), fixed: true },
  vault: made('vault'),
  beacon: made('beacon'),
  board: made('board', 2, 1),
  screen: one('televisionModern'),
  tv: {
    w: 2,
    d: 1,
    pieces: [
      { model: 'cabinetTelevision', size: { w: 2, d: 1 } },
      { model: 'televisionModern', onTop: true, offset: { x: 0.5, z: 0 } },
    ],
  },
  bookcase: one('bookcaseOpen'),
  library: {
    w: 2,
    d: 1,
    pieces: [
      { model: 'bookcaseClosedWide', size: { w: 2, d: 1 } },
      { model: 'books', onTop: true },
    ],
  },
  boxes: one('cardboardBoxClosed'),
  round: {
    w: 3,
    d: 3,
    rest: AROUND,
    pieces: [
      { fixture: 'round', at: { i: 1, j: 1 } },
      ...AROUND.map(({ at, facing }): Piece => ({ fixture: 'chair', at, rot: facing, soft: true })),
    ],
  },
  booth: {
    w: 3,
    d: 2,
    rest: [
      { at: { i: 0, j: 0 }, facing: 1 },
      { at: { i: 0, j: 1 }, facing: 1 },
      { at: { i: 2, j: 0 }, facing: 3 },
      { at: { i: 2, j: 1 }, facing: 3 },
    ],
    pieces: [
      { fixture: 'table', at: { i: 1, j: 0 }, size: { w: 1, d: 2 } },
      { fixture: 'bench', at: { i: 0, j: 0 }, size: { w: 1, d: 2 }, rot: 1, soft: true },
      { fixture: 'bench', at: { i: 2, j: 0 }, size: { w: 1, d: 2 }, rot: 3, soft: true },
    ],
  },
  bench: {
    w: 2,
    d: 1,
    rest: [
      { at: { i: 0, j: 0 }, facing: 0 },
      { at: { i: 1, j: 0 }, facing: 0 },
    ],
    pieces: [{ fixture: 'bench', size: { w: 2, d: 1 }, soft: true }],
  },
  sofa: { w: 2, d: 1, pieces: [{ model: 'loungeSofa', size: { w: 2, d: 1 } }] },
  'low-table': { w: 2, d: 1, pieces: [{ model: 'tableCoffee', size: { w: 2, d: 1 } }] },
  coffee: {
    w: 1,
    d: 1,
    pieces: [{ model: 'kitchenCabinet' }, { model: 'kitchenCoffeeMachine', onTop: true }],
  },
  cabinet: one('kitchenCabinet'),
  fridge: one('kitchenFridgeSmall'),
  vending: made('vending'),
  arcade: made('arcade'),
  'ping-pong': made('pingpong', 3, 2),
  counter: made('counter', 3, 2),
  plant: one('pottedPlant'),
  cactus: one('plantSmall1'),
  palm: made('palm'),
  green: made('green', 3, 1),
  aquarium: made('aquarium', 2, 1),
  lamp: one('lampSquareFloor'),
  speaker: one('speaker'),
  coats: one('coatRackStanding'),
  bin: one('trashcan'),
  rug: rug({ model: 'rugRectangle' }, 3, 2),
  'rug-round': rug({ model: 'rugRound' }, 3, 3),
  'rug-red': rug({ fixture: 'rug' }, 4, 2),
};

/** Cómo viene cada sala de serie, para empezar a cambiarla desde ahí. */
const item = (kind: FurnitureKind, x: number, z: number, rot = 0): RoomItem => ({
  kind,
  x,
  z,
  rot,
});
const desks = [item('desk', 1, 1), item('desk', 3, 1), item('plant', 5, 5)];
const pair = [item('desk', 1, 1), item('laptop', 3, 1), item('plant', 5, 5)];
export const USUAL_ITEMS: Record<RoomKind, readonly RoomItem[]> = {
  frontend: [...desks, item('bookcase', 0, 5, 1)],
  backend: [...pair, item('rug', 1, 3)],
  database: [...desks, item('library', 5, 3, 3), item('rack', 0, 4, 1)],
  auth: [...desks, item('vault', 0, 4, 1)],
  cicd: [
    ...pair,
    item('screen', 5, 4, 3),
    item('rack', 0, 4, 1),
    item('rack', 0, 5, 1),
    item('belt', 2, 3),
  ],
  security: [...desks, item('beacon', 5, 0)],
  kitchen: [
    item('fridge', 0, 0),
    item('coffee', 1, 0),
    item('cabinet', 2, 0),
    item('vending', 4, 0),
    item('bin', 5, 0),
    item('green', 6, 0),
    item('round', 1, 2),
    item('round', 5, 2),
    item('booth', 10, 3),
  ],
  reception: [
    item('counter', 0, 0),
    item('rug-red', 1, 3),
    item('bench', 0, 3, 1),
    item('palm', 5, 0),
    item('palm', 0, 5),
  ],
};

const quarter = (n: number): Quarter => (((n % 4) + 4) % 4) as Quarter;
/** Lo que ocupa ya girado. */
export const footprint = ({
  kind,
  rot,
}: Pick<RoomItem, 'kind' | 'rot'>): { w: number; d: number } => {
  const { w, d } = CATALOG[kind];
  return rot % 2 ? { w: d, d: w } : { w, d };
};
/** Un rectángulo del mueble, girado con él: mirar a +x lleva el frente a la derecha. */
function spin(r: CellRect, whole: { w: number; d: number }, rot: number): CellRect {
  switch (quarter(rot)) {
    case 0:
      return r;
    case 1:
      return { x: r.z, z: whole.w - r.x - r.w, w: r.d, d: r.w };
    case 2:
      return { x: whole.w - r.x - r.w, z: whole.d - r.z - r.d, w: r.w, d: r.d };
    case 3:
      return { x: whole.d - r.z - r.d, z: r.x, w: r.d, d: r.w };
  }
}

export interface Part extends Omit<Piece, 'at' | 'size' | 'rot'> {
  at: Cell;
  size: { w: number; d: number };
  rot: Quarter;
}
/** Un mueble puesto en su sala, ya en celdas de la planta. */
export interface Standing {
  parts: Part[];
  seat: { at: Cell; facing: Quarter } | null;
  rest: { at: Cell; facing: Quarter }[];
  coffee: Cell[];
}

export function stand(item: RoomItem, room: CellRect): Standing {
  const f = CATALOG[item.kind];
  const put = (at: Cell, size = { w: 1, d: 1 }) => {
    const r = spin({ x: at.i, z: at.j, ...size }, f, item.rot);
    return { at: { i: room.x + item.x + r.x, j: room.z + item.z + r.z }, size: { w: r.w, d: r.d } };
  };
  const angle = (item.rot * Math.PI) / 2;
  const [cos, sin] = [Math.round(Math.cos(angle)), Math.round(Math.sin(angle))];
  const parts = f.pieces.map(({ at = { i: 0, j: 0 }, size, rot = 0, offset, ...rest }): Part => ({
    ...rest,
    ...put(at, size),
    rot: quarter(rot + item.rot),
    ...(offset && {
      offset: { x: offset.x * cos + offset.z * sin, z: offset.z * cos - offset.x * sin },
    }),
  }));
  const facing = (turn: number) => quarter(turn + item.rot);
  const front = put({ i: 0, j: 1 }).at;
  return {
    parts,
    seat: f.seat ? { at: put(f.seat).at, facing: facing(2) } : null,
    rest: (f.rest ?? []).map((s) => ({ at: put(s.at).at, facing: facing(s.facing) })),
    coffee: item.kind === 'coffee' ? [front] : [],
  };
}

/** Por qué no se puede poner un mueble ahí. */
export type Refusal = 'outside' | 'taken' | 'blocks';

const keyOf = (i: number, j: number) => `${i},${j}`;
/** Las celdas que hay justo detrás de cada puerta. */
export const entriesOf = (room: CellRect, doors: readonly Cell[]): string[] =>
  doors
    .flatMap(({ i, j }) => [
      { i: i - 1, j },
      { i: i + 1, j },
      { i, j: j - 1 },
      { i, j: j + 1 },
    ])
    .filter((c) => within(c, room))
    .map((c) => keyOf(c.i, c.j));

/**
 * Pone los muebles de uno en uno y deja fuera los que no caben, se pisan o cierran el paso: siempre se
 * llega andando de cualquier puerta a cualquier silla. `null` si ese está puesto.
 */
export function checkItems(
  room: CellRect,
  doors: readonly Cell[],
  items: readonly RoomItem[],
): (Refusal | null)[] {
  const solid = new Set<string>();
  const soft = new Set<string>();
  // Justo detrás de cada puerta no se pone nada.
  const entries = entriesOf(room, doors);
  return items.map((it) => {
    const { w, d } = footprint(it);
    if (it.x + w > room.w || it.z + d > room.d) return 'outside';
    if (CATALOG[it.kind].flat) return null;
    const mine: { cell: string; hard: boolean }[] = stand(it, room)
      .parts.filter((p) => !p.onTop)
      .flatMap((p) => {
        const cells: { cell: string; hard: boolean }[] = [];
        for (let i = 0; i < p.size.w; i++) {
          for (let j = 0; j < p.size.d; j++) {
            cells.push({ cell: keyOf(p.at.i + i, p.at.j + j), hard: !p.soft });
          }
        }
        return cells;
      });
    if (mine.some(({ cell }) => solid.has(cell) || soft.has(cell))) return 'taken';
    const hard = mine.filter((c) => c.hard).map((c) => c.cell);
    const chairs = [...soft, ...mine.filter((c) => !c.hard).map((c) => c.cell)];
    const reached = walkable(room, entries, new Set([...solid, ...hard]));
    // Un rincón tapado no molesta; una puerta o una silla a la que no se llega, sí.
    if ([...entries, ...chairs].some((cell) => !reached.has(cell)) || !reached.size) {
      return 'blocks';
    }
    for (const c of mine) (c.hard ? solid : soft).add(c.cell);
    return null;
  });
}

const within = (c: Cell, r: CellRect) =>
  c.i >= r.x && c.i < r.x + r.w && c.j >= r.z && c.j < r.z + r.d;

/** Hasta dónde se llega andando desde las puertas o, si no hay, desde el espacio más grande. */
export function walkable(
  room: CellRect,
  entries: readonly string[],
  solid: ReadonlySet<string>,
): Set<string> {
  const free = new Set<string>();
  for (let i = room.x; i < room.x + room.w; i++) {
    for (let j = room.z; j < room.z + room.d; j++) {
      if (!solid.has(`${i},${j}`)) free.add(`${i},${j}`);
    }
  }
  let best = new Set<string>();
  for (const start of entries.length ? entries.slice(0, 1) : [...free]) {
    if (!free.delete(start)) continue;
    const seen = new Set([start]);
    for (const cell of seen) {
      const [i = 0, j = 0] = cell.split(',').map(Number);
      for (const next of [`${i - 1},${j}`, `${i + 1},${j}`, `${i},${j - 1}`, `${i},${j + 1}`]) {
        if (free.delete(next)) seen.add(next);
      }
    }
    if (seen.size > best.size) best = seen;
  }
  return best;
}
