import { z } from 'zod';

/** Catálogo de muebles (ADR 0044). Lista cerrada: nunca una dirección, un archivo ni texto libre. */
export const FURNITURE = [
  // Para trabajar.
  'desk',
  'laptop',
  'rack',
  'belt',
  'vault',
  'beacon',
  'board',
  'screen',
  'tv',
  'bookcase',
  'library',
  'boxes',
  // Para descansar.
  'round',
  'booth',
  'bench',
  'sofa',
  'low-table',
  'coffee',
  'cabinet',
  'fridge',
  'vending',
  'arcade',
  'ping-pong',
  // Para decorar.
  'counter',
  'plant',
  'cactus',
  'palm',
  'green',
  'aquarium',
  'lamp',
  'speaker',
  'coats',
  'bin',
  'rug',
  'rug-round',
  'rug-red',
] as const;
export const furnitureKind = z.enum(FURNITURE);
export type FurnitureKind = z.infer<typeof furnitureKind>;
export const MAX_ITEMS = 24;

/** Un mueble en su sala: la esquina de su huella, en celdas desde la de la sala, y cuartos de vuelta. */
export const roomItem = z.strictObject({
  kind: furnitureKind,
  x: z.number().int().min(0).max(47),
  z: z.number().int().min(0).max(7),
  rot: z.number().int().min(0).max(3),
});
export type RoomItem = z.infer<typeof roomItem>;
export const roomItems = z.array(roomItem).max(MAX_ITEMS);
