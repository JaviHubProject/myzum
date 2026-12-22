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
export const towerShape = z.enum(['spire', 'prow', 'antenna', 'terrace', 'sail', 'pineapple']);
export type TowerShape = z.infer<typeof towerShape>;

/** Lo que falte lo pone Myzum, según el orden del proyecto. */
export const towerLook = z.strictObject({
  shape: towerShape.optional(),
  /** Color de la fachada. */
  color: hexColor.optional(),
  /** Color de los remates: la azotea y el alero. */
  trim: hexColor.optional(),
});
export type TowerLook = z.infer<typeof towerLook>;

/** Personajes que puede ser un agente. Si falta, el de su papel. */
export const agentLook = z.enum(['woman-1', 'woman-2', 'man-1', 'man-2', 'worker', 'robot']);
export type AgentLook = z.infer<typeof agentLook>;
