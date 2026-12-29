import { z } from 'zod';
import { commitSha, epochMs, githubLogin } from './ids.ts';
import { eventKind, eventStatus, myzumEvent, severity } from './events.ts';

/**
 * Lo que se copia de un webhook de GitHub (ADR 0003, 0011, 0034): el objeto pequeño que sale del
 * extractor. Aún no es de ningún proyecto; eso lo decide la página de su dueño.
 */
export const repoSignal = z.strictObject({
  /** Sale del contenido firmado, no de una cabecera: el mismo hecho da siempre la misma clave. */
  key: z
    .string()
    .regex(/^[a-z]+(?:-[a-z0-9_]+)+$/)
    .min(10)
    .max(40),
  kind: eventKind,
  status: eventStatus,
  occurredAt: epochMs,
  ref: z.string().min(1).max(255).optional(),
  sha: commitSha.optional(),
  message: z.string().min(1).max(200).optional(),
  actor: githubLogin.optional(),
  workflow: z.string().min(1).max(100).optional(),
  job: z.string().min(1).max(100).optional(),
  /** Ejecución de la que es un trabajo: solo se le hace caso si esa ya se conoce y es de fiar. */
  run: z.number().int().positive().optional(),
  severity: severity.optional(),
});
export type RepoSignal = z.infer<typeof repoSignal>;

/** Un repo tal como lo cuenta GitHub. `private` manda sobre lo que diga la config de su dueño. */
export const repoFacts = z.strictObject({
  id: z.number().int().positive(),
  name: z.string().regex(/^[\w.-]{1,100}$/),
  private: z.boolean(),
});
export type RepoFacts = z.infer<typeof repoFacts>;

/** Un evento en el historial de su página. */
export const storedEvent = z.strictObject({
  /** Repo del que viene: si se desconecta, sus eventos dejan de salir. */
  repo: repoFacts.omit({ name: true }),
  /** Desde cuándo puede verlo el modo seguro (T10). */
  safeAt: epochMs,
  event: myzumEvent,
});
export type StoredEvent = z.infer<typeof storedEvent>;
