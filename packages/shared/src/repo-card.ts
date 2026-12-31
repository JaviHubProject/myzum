import { z } from 'zod';
import { httpsUrl, PROJECT_LINKS, stack } from './links.ts';
import { roomKind } from './presets.ts';
import { repoFacts } from './repo-event.ts';
import type { RepoFacts } from './repo-event.ts';
import { safeText } from './text.ts';

/** Un repo público de la lista para elegir (ADR 0039). */
export const repoCard = repoFacts.pick({ id: true, name: true }).extend({
  about: safeText(200).optional(),
  language: safeText(24).optional(),
});
export type RepoCard = z.infer<typeof repoCard>;

/** Con lo que se levanta un edificio: lo que ese repo ya enseña a cualquiera en GitHub. */
export const repoDetails = repoFacts.pick({ id: true, name: true }).extend({
  about: safeText(400).optional(),
  stack: stack.optional(),
  links: z.array(z.strictObject({ kind: z.enum(PROJECT_LINKS), url: httpsUrl })).max(2),
  /** Salas que tienen sentido según sus lenguajes. Falta si no se sabe. */
  rooms: z.array(roomKind).max(12).optional(),
  /**
   * Los departamentos que le corresponden (ADR 0048, 0053), según sus carpetas, si es público, y sus
   * automatismos.
   */
  parts: z
    .array(z.strictObject({ kind: roomKind, name: safeText(40), en: safeText(40).optional() }))
    .max(10)
    .optional(),
});
export type RepoDetails = z.infer<typeof repoDetails>;

/** Lo que se rellena al asociar un repo a un edificio. De uno privado no lleva enlace al código. */
export const repoSheet = repoDetails.omit({ id: true, name: true });
export type RepoSheet = z.infer<typeof repoSheet>;
/** Un repo conectado, tal como lo ve su dueño en el editor. */
export type OwnedRepo = RepoFacts & { facts?: RepoSheet };
