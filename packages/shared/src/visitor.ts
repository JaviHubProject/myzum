import { z } from 'zod';
import { commitSha, epochMs, githubLogin, localId } from './ids.ts';
import { eventKind, eventStatus, severity, stage } from './events.ts';

/**
 * Lo que un visitante puede recibir de un evento, por modo (ADR 0002). Los esquemas son
 * `strict`: un campo de más hace fallar la validación y el mensaje no se envía. Las
 * proyecciones (M3) construyen estos objetos desde un `MyzumEvent`.
 */

/** Modo completo: datos reales, con los campos sensibles solo si el dueño los activó. */
export const fullVisitorEvent = z.strictObject({
  mode: z.literal('full'),
  projectId: localId,
  kind: eventKind,
  status: eventStatus,
  at: epochMs,
  stage: stage.optional(),
  ref: z.string().max(255).optional(),
  sha: commitSha.optional(),
  message: z.string().max(200).optional(),
  actor: githubLogin.optional(),
  workflow: z.string().max(100).optional(),
  job: z.string().max(100).optional(),
  severity: severity.optional(),
  openAlerts: z.number().int().nonnegative().optional(),
  aiAssisted: z.boolean().optional(),
});
export type FullVisitorEvent = z.infer<typeof fullVisitorEvent>;

/** Acciones genéricas que hacen los agentes en modo seguro. */
export const GENERIC_ACTIONS = [
  'building',
  'testing',
  'deploying',
  'releasing',
  'working',
] as const;
export const genericAction = z.enum(GENERIC_ACTIONS);
export type GenericAction = z.infer<typeof genericAction>;

export const HOUR_MS = 3_600_000;

/**
 * Modo seguro: sin seguridad, sin mensajes, ramas, autores, SHAs ni nombres de workflow.
 * La marca de tiempo va redondeada a la hora (la entrega además se agrupa con jitter).
 */
export const safeVisitorEvent = z.strictObject({
  mode: z.literal('safe'),
  projectId: localId,
  action: genericAction,
  outcome: z.enum(['running', 'ok', 'fail']),
  at: epochMs.refine((t) => t % HOUR_MS === 0, 'en modo seguro la hora va redondeada'),
});
export type SafeVisitorEvent = z.infer<typeof safeVisitorEvent>;

export const visitorEvent = z.discriminatedUnion('mode', [fullVisitorEvent, safeVisitorEvent]);
export type VisitorEvent = z.infer<typeof visitorEvent>;
