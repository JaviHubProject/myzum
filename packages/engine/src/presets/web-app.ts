import type { Cell, CellRect } from '../core/grid.ts';
import type {
  AgentDef,
  FurnitureDef,
  PresetDef,
  ProceduralDef,
  RoomDef,
  SeatDef,
} from '../core/preset.ts';

/**
 * Preset "web-app": seis salas de trabajo en dos filas, cocina y recepción delante.
 *
 *      x: 0      5 6 7     12 13 14    19
 *  z 0  ┌─ Frontend ─┬─ Backend ──┬─ Datos ────┐
 *       │            D            D            │   D = puerta
 *  z 6  ├────D───────┼─────D──────┼─────D──────┤
 *       │ Auth       D  CI/CD     D  Seguridad │
 *  z13  ├────D───────┴─────D──────┼─────D──────┤
 *       │ Cocina                  D Recepción  │
 *  z19  └─────────────────────────┴────────────┘
 */
const W = 20;
const H = 20;
const ROOM = 6;

const rect = (x: number, z: number, w = ROOM, d = ROOM): CellRect => ({ x, z, w, d });

const rooms: RoomDef[] = [
  {
    id: 'front',
    kind: 'frontend',
    name: { es: 'Frontend', en: 'Frontend' },
    rect: rect(0, 0),
    color: '#5b7fe0',
  },
  {
    id: 'back',
    kind: 'backend',
    name: { es: 'Backend', en: 'Backend' },
    rect: rect(7, 0),
    color: '#3fa595',
  },
  {
    id: 'db',
    kind: 'database',
    name: { es: 'Base de datos', en: 'Database' },
    rect: rect(14, 0),
    color: '#8b6bd6',
  },
  {
    id: 'auth',
    kind: 'auth',
    name: { es: 'Auth y secretos', en: 'Auth & secrets' },
    rect: rect(0, 7),
    color: '#d7a43c',
  },
  {
    id: 'ci',
    kind: 'cicd',
    name: { es: 'CI/CD', en: 'CI/CD' },
    rect: rect(7, 7),
    color: '#e0794a',
  },
  {
    id: 'sec',
    kind: 'security',
    name: { es: 'Seguridad', en: 'Security' },
    rect: rect(14, 7),
    color: '#d04a5a',
  },
  {
    id: 'kitchen',
    kind: 'kitchen',
    name: { es: 'Cocina', en: 'Kitchen' },
    rect: rect(0, 14, 13, 6),
    color: '#c9b79c',
  },
  {
    id: 'reception',
    kind: 'reception',
    name: { es: 'Recepción', en: 'Reception' },
    rect: rect(14, 14),
    color: '#9aa7b8',
  },
];

const partitions: CellRect[] = [
  { x: 6, z: 0, w: 1, d: 13 }, // entre la columna 1 y la 2 (filas de trabajo)
  { x: 13, z: 0, w: 1, d: 20 }, // entre la columna 2 y la 3 (hasta el fondo)
  { x: 0, z: 6, w: W, d: 1 }, // entre la fila de arriba y la de en medio
  { x: 0, z: 13, w: W, d: 1 }, // entre la fila de en medio y cocina/recepción
];

const doors: Cell[] = [
  { i: 6, j: 2 },
  { i: 13, j: 2 }, // fila de arriba
  { i: 6, j: 9 },
  { i: 13, j: 9 }, // fila de en medio
  { i: 3, j: 6 },
  { i: 10, j: 6 },
  { i: 16, j: 6 }, // arriba ↔ en medio
  { i: 3, j: 13 },
  { i: 10, j: 13 },
  { i: 16, j: 13 }, // en medio ↔ cocina/recepción
  { i: 13, j: 16 }, // cocina ↔ recepción
];

const furniture: FurnitureDef[] = [];
const procedural: ProceduralDef[] = [];
const seats: SeatDef[] = [];

/** Dos puestos por sala: escritorio de 2×1 contra la pared del fondo y silla delante. */
function workstations(room: RoomDef, laptop = false) {
  const { x, z } = room.rect;
  [x + 1, x + 3].forEach((dx, k) => {
    furniture.push(
      {
        model: 'desk',
        room: room.id,
        at: { i: dx, j: z + 1 },
        rot: 0,
        size: { w: 2, d: 1 },
        blocks: true,
        // El mueble es más corto que su huella: se centra delante de la silla.
        offset: { x: -0.5, z: 0 },
      },
      {
        model: laptop && k === 1 ? 'laptop' : 'computerScreen',
        room: room.id,
        at: { i: dx, j: z + 1 },
        rot: 0,
        size: { w: 1, d: 1 },
        blocks: false,
        onTop: true,
        offset: { x: 0, z: -0.16 },
      },
      {
        model: 'computerKeyboard',
        room: room.id,
        at: { i: dx, j: z + 1 },
        rot: 0,
        size: { w: 1, d: 1 },
        blocks: false,
        onTop: true,
        offset: { x: 0, z: 0.2 },
      },
      {
        model: 'chairDesk',
        room: room.id,
        at: { i: dx, j: z + 2 },
        rot: 2,
        size: { w: 1, d: 1 },
        blocks: false,
      },
    );
    seats.push({ id: `${room.id}-${k + 1}`, room: room.id, at: { i: dx, j: z + 2 }, facing: 2 });
  });
  furniture.push({
    model: 'pottedPlant',
    room: room.id,
    at: { i: x + 5, j: z + 5 },
    rot: 0,
    size: { w: 1, d: 1 },
    blocks: true,
  });
}

const byId = (id: string): RoomDef => {
  const room = rooms.find((r) => r.id === id);
  if (!room) throw new Error(`web-app: sala inexistente ${id}`);
  return room;
};
workstations(byId('front'));
workstations(byId('back'), true);
workstations(byId('db'));
workstations(byId('auth'));
workstations(byId('ci'), true);
workstations(byId('sec'));

// Decoración y objetos procedurales por sala.
furniture.push(
  {
    model: 'bookcaseOpen',
    room: 'front',
    at: { i: 0, j: 5 },
    rot: 1,
    size: { w: 1, d: 1 },
    blocks: true,
  },
  {
    model: 'rugRectangle',
    room: 'back',
    at: { i: 8, j: 3 },
    rot: 0,
    size: { w: 3, d: 2 },
    blocks: false,
  },
  {
    model: 'bookcaseClosedWide',
    room: 'db',
    at: { i: 19, j: 3 },
    rot: 3,
    size: { w: 1, d: 2 },
    blocks: true,
  },
  {
    model: 'books',
    room: 'db',
    at: { i: 19, j: 3 },
    rot: 3,
    size: { w: 1, d: 1 },
    blocks: false,
    onTop: true,
  },
  {
    model: 'televisionModern',
    room: 'ci',
    at: { i: 12, j: 11 },
    rot: 3,
    size: { w: 1, d: 1 },
    blocks: true,
  },
  {
    model: 'bear',
    room: 'sec',
    at: { i: 19, j: 11 },
    rot: 3,
    size: { w: 1, d: 1 },
    blocks: false,
    onWall: true,
  },
);
procedural.push(
  { kind: 'rack', room: 'db', at: { i: 14, j: 4 }, size: { w: 1, d: 1 }, rot: 1 },
  { kind: 'rack', room: 'ci', at: { i: 7, j: 11 }, size: { w: 1, d: 1 }, rot: 1 },
  { kind: 'rack', room: 'ci', at: { i: 7, j: 12 }, size: { w: 1, d: 1 }, rot: 1 },
  { kind: 'belt', room: 'ci', at: { i: 9, j: 10 }, size: { w: 3, d: 1 }, rot: 0 },
  { kind: 'vault', room: 'auth', at: { i: 0, j: 11 }, size: { w: 1, d: 1 }, rot: 1 },
  { kind: 'beacon', room: 'sec', at: { i: 19, j: 7 }, size: { w: 1, d: 1 }, rot: 0 },
);

// Cocina: muebles contra la pared del fondo, cafetera y zona de sofá.
furniture.push(
  {
    model: 'kitchenCabinet',
    room: 'kitchen',
    at: { i: 1, j: 14 },
    rot: 0,
    size: { w: 1, d: 1 },
    blocks: true,
  },
  {
    model: 'kitchenCoffeeMachine',
    room: 'kitchen',
    at: { i: 1, j: 14 },
    rot: 0,
    size: { w: 1, d: 1 },
    blocks: false,
    onTop: true,
  },
  {
    model: 'kitchenCabinet',
    room: 'kitchen',
    at: { i: 2, j: 14 },
    rot: 0,
    size: { w: 1, d: 1 },
    blocks: true,
  },
  {
    model: 'kitchenFridgeSmall',
    room: 'kitchen',
    at: { i: 0, j: 14 },
    rot: 0,
    size: { w: 1, d: 1 },
    blocks: true,
  },
  {
    model: 'loungeSofa',
    room: 'kitchen',
    at: { i: 8, j: 18 },
    rot: 2,
    size: { w: 2, d: 1 },
    blocks: true,
  },
  {
    model: 'tableCoffee',
    room: 'kitchen',
    at: { i: 8, j: 16 },
    rot: 0,
    size: { w: 2, d: 1 },
    blocks: true,
  },
  {
    model: 'rugRound',
    room: 'kitchen',
    at: { i: 7, j: 15 },
    rot: 0,
    size: { w: 4, d: 4 },
    blocks: false,
  },
  {
    model: 'plantSmall1',
    room: 'kitchen',
    at: { i: 12, j: 19 },
    rot: 0,
    size: { w: 1, d: 1 },
    blocks: true,
  },
  {
    model: 'trashcan',
    room: 'kitchen',
    at: { i: 5, j: 14 },
    rot: 0,
    size: { w: 1, d: 1 },
    blocks: true,
  },
);

// Recepción: zona exterior donde aparecen los visitantes.
furniture.push(
  {
    model: 'rugSquare',
    room: 'reception',
    at: { i: 15, j: 15 },
    rot: 0,
    size: { w: 4, d: 4 },
    blocks: false,
  },
  {
    model: 'coatRackStanding',
    room: 'reception',
    at: { i: 19, j: 14 },
    rot: 0,
    size: { w: 1, d: 1 },
    blocks: true,
  },
  {
    model: 'plantSmall2',
    room: 'reception',
    at: { i: 14, j: 19 },
    rot: 0,
    size: { w: 1, d: 1 },
    blocks: true,
  },
);

const agents: AgentDef[] = [
  { id: 'lin', role: 'frontend', name: 'Lin', seat: 'front-1' },
  { id: 'bo', role: 'backend', name: 'Bo', seat: 'back-1' },
  { id: 'dana', role: 'data', name: 'Dana', seat: 'db-1' },
  { id: 'kai', role: 'devops', name: 'Kai', seat: 'ci-1' },
  { id: 'osa', role: 'security', name: 'Osa', seat: 'sec-1' },
  { id: 'libe', role: 'observability', name: 'Libe', seat: 'auth-1' },
];

export const webAppPreset: PresetDef = {
  id: 'web-app',
  size: { w: W, h: H },
  rooms,
  partitions,
  doors,
  furniture,
  procedural,
  seats,
  coffeeSpots: [
    { i: 1, j: 15 },
    { i: 2, j: 15 },
  ],
  entrance: { i: 19, j: 19 },
  agents,
};
