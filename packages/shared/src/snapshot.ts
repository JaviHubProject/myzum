import { z } from 'zod';
import { LIMITS } from './config/v1.ts';
import { EVENT_KINDS } from './events.ts';
import type { VisitorMode } from './modes.ts';
import { fullVisitorEvent, GENERIC_ACTIONS, safeVisitorEvent } from './visitor.ts';

/**
 * Estado actual de los proyectos públicos de una página, por modo
 * (GET /api/p/:slug/snapshot, modo degradado del ADR 0006). El modo lo decide el
 * servidor (ADR 0015) y cada respuesta se valida con el esquema `.strict()` de SU modo
 * antes de enviarse (ADR 0002). Los snapshots no llevan hora del servidor ni revisión
 * de la config: no hacen falta y revelarían cuándo y cuánto se edita.
 */

/** Avisos de cada proyecto con los que se rehace el camino de sus últimos cambios (ADR 0048). */
export const RECENT_EVENTS = 12;
/** Y sus trabajos, aparte: un workflow con muchos no puede dejar sin contar los demás (ADR 0049). */
export const RECENT_JOBS = 24;
/** Como mucho, esos y el último de cada tipo. */
export const MAX_FULL_SNAPSHOT_EVENTS =
  LIMITS.projects * (EVENT_KINDS.length + RECENT_EVENTS + RECENT_JOBS);
/** Como mucho, la última acción genérica de cada tipo por proyecto. */
export const MAX_SAFE_SNAPSHOT_EVENTS = LIMITS.projects * GENERIC_ACTIONS.length;

export const fullSnapshot = z.strictObject({
  mode: z.literal('full'),
  events: z.array(fullVisitorEvent).max(MAX_FULL_SNAPSHOT_EVENTS),
});
export type FullSnapshot = z.infer<typeof fullSnapshot>;

export const safeSnapshot = z.strictObject({
  mode: z.literal('safe'),
  events: z.array(safeVisitorEvent).max(MAX_SAFE_SNAPSHOT_EVENTS),
});
export type SafeSnapshot = z.infer<typeof safeSnapshot>;

/**
 * Simulación: ningún dato real (ADR 0005). Ni estado, ni recuentos, ni marcas de tiempo:
 * la respuesta es idéntica haya o no actividad real (T9). Los eventos los genera el
 * navegador con `@myzum/simulator`.
 */
export const simSnapshot = z.strictObject({ mode: z.literal('sim') });
export type SimSnapshot = z.infer<typeof simSnapshot>;

/** Esquema con el que el servidor valida el snapshot de cada modo antes de enviarlo. */
export const snapshotFor = {
  full: fullSnapshot,
  safe: safeSnapshot,
  sim: simSnapshot,
} as const satisfies Record<VisitorMode, z.ZodType>;

export type Snapshot<M extends VisitorMode = VisitorMode> = z.infer<(typeof snapshotFor)[M]>;

/** Para el cliente: cualquier snapshot, discriminado por `mode`. */
export const visitorSnapshot = z.discriminatedUnion('mode', [
  fullSnapshot,
  safeSnapshot,
  simSnapshot,
]);
