/** Modos de visitante. El filtrado por modo se hace SIEMPRE en el servidor (ADR 0002). */
export const VISITOR_MODES = ['full', 'safe', 'sim'] as const;
export type VisitorMode = (typeof VISITOR_MODES)[number];
