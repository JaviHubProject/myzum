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
