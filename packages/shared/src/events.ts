import { z } from 'zod';
import { commitSha, epochMs, githubLogin, localId } from './ids.ts';

/**
 * Evento normalizado que guarda el PageDO (historial). Es la salida de los conectores
 * tras la extracción por lista blanca (ADR 0003, 0011). NUNCA se envía tal cual a un
 * visitante: siempre pasa por la proyección de su modo (ADR 0002).
 *
 * No existen aquí, a propósito: emails, nombres reales, listas de archivos, diffs,
 * contenido de código ni nombres de repos privados.
 */
export const EVENT_KINDS = [
  'ci.run', // workflow_run
  'ci.job', // workflow_job
  'ci.check', // check_suite
  'release.published',
  'deploy',
  'security.alert', // code_scanning_alert, dependabot_alert
  'manual.status',
] as const;
export const eventKind = z.enum(EVENT_KINDS);
export type EventKind = z.infer<typeof eventKind>;

export const EVENT_STATUSES = [
  'queued',
  'in_progress',
  'success',
  'failure',
  'cancelled',
  'neutral',
  'opened',
  'resolved',
] as const;
export const eventStatus = z.enum(EVENT_STATUSES);
export type EventStatus = z.infer<typeof eventStatus>;

/**
 * Qué parte del camino de un cambio es un aviso (ADR 0048): se deduce del nombre del workflow al
 * recibirlo. `scan` es un análisis de seguridad, y solo se dice si su dueño enseña la seguridad.
 */
export const STAGES = ['build', 'test', 'scan', 'deploy', 'docs', 'upkeep'] as const;
export const stage = z.enum(STAGES);
export type Stage = z.infer<typeof stage>;

export const severity = z.enum(['low', 'medium', 'high', 'critical']);

export const myzumEvent = z.strictObject({
  id: z.string().min(10).max(40),
  projectId: localId,
  connector: z.enum(['github', 'manual']),
  kind: eventKind,
  status: eventStatus,
  occurredAt: epochMs,
  receivedAt: epochMs,
  stage: stage.optional(),
  // --- Campos sensibles: solo pueden salir en modo completo y si el dueño lo activa.
  /** Rama o tag (sin `refs/heads/`). */
  ref: z.string().max(255).optional(),
  sha: commitSha.optional(),
  /** Solo la primera línea del mensaje de commit, recortada. */
  message: z.string().max(200).optional(),
  /** Login público de GitHub del autor; nunca su email ni su nombre real. */
  actor: githubLogin.optional(),
  workflow: z.string().max(100).optional(),
  /** Trabajo dentro de su workflow (ADR 0049). */
  job: z.string().max(100).optional(),
  // --- Seguridad: nunca sale en modo seguro.
  severity: severity.optional(),
  /** Alertas abiertas tras este evento (recuento). */
  openAlerts: z.number().int().nonnegative().optional(),
  // --- Derivados calculados en la ingesta (ADR 0003).
  /** Commit con trailer Co-authored-by de un asistente de IA (sala de IA, Fase 3). */
  aiAssisted: z.boolean().optional(),
});
export type MyzumEvent = z.infer<typeof myzumEvent>;

/** Tipos de evento que pertenecen a seguridad: el modo seguro los elimina enteros. */
export const SECURITY_EVENT_KINDS: ReadonlySet<EventKind> = new Set(['security.alert']);
