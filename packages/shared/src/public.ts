import { z } from 'zod';
import { agentOverride, LIMITS, pageTheme, projectId, roomOverride } from './config/v1.ts';
import { cv, cvFile } from './cv.ts';
import { pageSlug } from './ids.ts';
import { pageLinks, projectLinks, stack } from './links.ts';
import { towerLook } from './looks.ts';
import { projectShows, visitorMode } from './modes.ts';
import { presetId } from './presets.ts';
import { localizedText, safeText } from './text.ts';

/**
 * Lo único que sale de una página hacia un visitante anónimo (GET /api/p/:slug). Lista
 * blanca (ADR 0002, 0015): cada campo nuevo se añade aquí, a la proyección y a los
 * canarios. Nunca lleva pageId, accountId, ownerLogin, orígenes ni proyectos ocultos.
 */
export const publicProject = z.strictObject({
  id: projectId,
  name: safeText(60),
  summary: localizedText(400),
  links: projectLinks.optional(),
  stack: stack.optional(),
  tower: towerLook.optional(),
  preset: presetId,
  shows: projectShows.optional(),
  rooms: z.array(roomOverride).max(LIMITS.roomsPerOffice).optional(),
  agents: z
    .array(agentOverride.omit({ crew: true }))
    .max(LIMITS.agentsPerOffice)
    .optional(),
});
export type PublicProject = z.infer<typeof publicProject>;

export const publicPage = z.strictObject({
  /**
   * Modo de ESTA visita, asignado por el servidor (ADR 0015): hoy sale de la config del
   * dueño y en M5 también de un enlace compartido válido. Nunca de lo que pida el cliente.
   */
  mode: visitorMode,
  page: z.strictObject({
    slug: pageSlug,
    displayName: safeText(60),
    title: localizedText(80),
    tagline: localizedText(160).optional(),
    links: pageLinks.optional(),
    cv: cv.optional(),
    /** Hay un PDF del CV para leer y descargar. */
    cvFile: cvFile.optional(),
    theme: pageTheme,
    /** Modo por defecto de la página. El de cada visita es `mode` (ADR 0015). */
    defaultMode: visitorMode,
  }),
  /**
   * Este Myzum tiene directo y se puede usar un código. No dice si hay alguno: es igual en todas las
   * páginas. En un sitio personal no está.
   */
  live: z.literal(true).optional(),
  /** Solo proyectos públicos, ya ordenados. */
  projects: z.array(publicProject).max(LIMITS.projects),
});
export type PublicPage = z.infer<typeof publicPage>;
