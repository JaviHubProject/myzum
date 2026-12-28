import { z } from 'zod';
import { hexColor } from './text.ts';

/**
 * Aspecto de la ciudad, las torres y los agentes (ADR 0029). Todo son listas cerradas y colores
 * `#rrggbb`: nunca una dirección, un archivo ni texto libre.
 */

/** Hora del día en la ciudad. */
export const cityTime = z.enum(['night', 'dusk', 'day']);
export type CityTime = z.infer<typeof cityTime>;

/** Forma de la torre, con su azotea. */
export const towerShape = z.enum([
  'spire',
  'prow',
  'antenna',
  'terrace',
  'sail',
  'pineapple',
  'twist',
  'drum',
  'steps',
  'clock',
  'helipad',
  'crystal',
  'greenhouse',
  'stack',
]);
export type TowerShape = z.infer<typeof towerShape>;

/** Dibujo de las ventanas y altura. Si faltan, los de su forma. */
export const towerFacade = z.enum(['grid', 'bands', 'fins']);
export type TowerFacade = z.infer<typeof towerFacade>;
export const towerHeight = z.enum(['low', 'tall']);
export type TowerHeight = z.infer<typeof towerHeight>;

/** Accesorios: valen para cualquier forma (ADR 0043). */
export const towerExtra = z.enum([
  'garden',
  'fountain',
  'flags',
  'cafe',
  'sign',
  'screen',
  'vines',
  'lights',
  'rings',
  'solar',
  'balloon',
  'beams',
]);
export type TowerExtra = z.infer<typeof towerExtra>;
export const MAX_EXTRAS = 5;

/** Lo que falte lo pone Myzum, según el orden del proyecto. */
export const towerLook = z.strictObject({
  shape: towerShape.optional(),
  /** Color de la fachada. */
  color: hexColor.optional(),
  /** Color de los remates: la azotea y el alero. */
  trim: hexColor.optional(),
  facade: towerFacade.optional(),
  height: towerHeight.optional(),
  extras: z.array(towerExtra).max(MAX_EXTRAS).optional(),
});
export type TowerLook = z.infer<typeof towerLook>;

/** Personajes que puede ser un agente. Si falta, el de su papel. */
export const agentLook = z.enum([
  ...(['woman-1', 'woman-2', 'woman-3', 'woman-4', 'woman-5', 'woman-6'] as const),
  ...(['man-1', 'man-2', 'man-3', 'man-4', 'man-5', 'man-6', 'man-7'] as const),
  ...(['worker', 'robot', 'alien', 'knight', 'zombie'] as const),
]);
export type AgentLook = z.infer<typeof agentLook>;
