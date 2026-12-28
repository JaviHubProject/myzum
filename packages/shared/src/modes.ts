import { z } from 'zod';

/**
 * Modos de visitante. El filtrado por modo se hace SIEMPRE en el servidor (ADR 0002).
 * - full: eventos reales con lo que el dueño decida mostrar.
 * - safe: eventos reales genéricos, sin seguridad ni datos sensibles.
 * - sim:  ningún dato real; los eventos los genera el navegador (ADR 0005).
 */
export const VISITOR_MODES = ['full', 'safe', 'sim'] as const;
export const visitorMode = z.enum(VISITOR_MODES);
export type VisitorMode = z.infer<typeof visitorMode>;

/**
 * Qué se ve dentro de un edificio, si su dueño lo decide aparte (ADR 0046): lo real, a quien tenga
 * código; actividad inventada; o nada. En los dos últimos, lo real no sale del servidor para nadie.
 */
export const SHOWS = ['real', 'sim', 'calm'] as const;
export const projectShows = z.enum(SHOWS);
export type ProjectShows = z.infer<typeof projectShows>;
