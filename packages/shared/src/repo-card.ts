import { z } from 'zod';
import { httpsUrl, PROJECT_LINKS, stack } from './links.ts';
import { repoFacts } from './repo-event.ts';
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
});
export type RepoDetails = z.infer<typeof repoDetails>;
