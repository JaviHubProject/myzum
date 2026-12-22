import type { VisitorMode } from '@myzum/shared';

/** De más a menos detalle. */
const ORDER: readonly VisitorMode[] = ['full', 'safe', 'sim'];

/**
 * Modos que puede elegir quien visita: el que asignó el servidor y los que enseñan menos.
 * Nunca uno más abierto (ADR 0015). Es solo una forma de mirar: no se envía a ningún sitio,
 * y lo que el modo asignado no permite ver ni siquiera ha llegado al navegador.
 */
export const allowedModes = (assigned: VisitorMode): VisitorMode[] =>
  // Un modo desconocido no ofrece ninguno: con -1, `slice` daría justo el final de la lista.
  ORDER.includes(assigned) ? ORDER.slice(ORDER.indexOf(assigned)) : [];
