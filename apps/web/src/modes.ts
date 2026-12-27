import type { VisitorMode } from '@myzum/shared';

/**
 * Cómo se puede mirar una ciudad: con eventos reales, que solo da un código (ADR 0035), en calma o
 * con actividad inventada.
 */
export type Look = 'live' | 'calm' | 'sim';

/** Las formas de mirar que hay en esta visita, primero la de entrada. `sim` está siempre. */
export const looksFor = (assigned: VisitorMode, hasCode: boolean): Look[] =>
  hasCode ? ['live', 'sim'] : assigned === 'sim' ? ['sim'] : ['calm', 'sim'];
