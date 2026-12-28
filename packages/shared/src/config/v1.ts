import { z } from 'zod';
import { githubLogin, localId, pageSlug } from '../ids.ts';
import { cv } from '../cv.ts';
import { roomItems } from '../furniture.ts';
import { pageLinks, projectLinks, stack } from '../links.ts';
import { projectShows, visitorMode } from '../modes.ts';
import { agentRole, presetId, roomKind } from '../presets.ts';
import { agentLook, cityTime, towerLook } from '../looks.ts';
import { hexColor, localizedText, safeText } from '../text.ts';

/** Límites de escala (requisito: 30–50 proyectos por página sin rediseño). */
export const LIMITS = {
  projects: 50,
  sourcesPerProject: 5,
  roomsPerOffice: 12,
  agentsPerOffice: 12,
} as const;

export const DEFAULT_THEME = {
  bgFrom: '#3b1a66',
  bgTo: '#0f0819',
  accent: '#ffd24a',
  font: 'outfit',
} as const;

/** Tema visual: solo colores #rrggbb y una fuente de una lista cerrada (nunca una URL). */
export const pageTheme = z.strictObject({
  bgFrom: hexColor.default(DEFAULT_THEME.bgFrom),
  bgTo: hexColor.default(DEFAULT_THEME.bgTo),
  accent: hexColor.default(DEFAULT_THEME.accent),
  font: z.enum(['outfit']).default(DEFAULT_THEME.font),
  /** Hora del día en la ciudad; si falta, de noche (ADR 0029). */
  time: cityTime.optional(),
});

/**
 * Qué datos de GitHub enseña el modo COMPLETO de este origen. Todo apagado por defecto:
 * mostrar algo es una decisión explícita del dueño (privacidad por defecto).
 */
const fullModeDisplay = z.strictObject({
  commitMessages: z.boolean().default(false),
  branches: z.boolean().default(false),
  authors: z.boolean().default(false),
  securityDetails: z.boolean().default(false),
});

const githubSource = z.strictObject({
  connector: z.literal('github'),
  /** Id numérico del repo (estable aunque cambie de nombre). */
  repoId: z.number().int().positive(),
  repoVisibility: z.enum(['public', 'private']),
  /**
   * Con un repo privado, el proyecto entero (nombre, resumen y enlaces) no se publica hasta poner
   * esto a `true`. Nunca expone el nombre del repo ni su código.
   */
  privateOptIn: z.boolean().default(false),
  /** Workflow que el dueño marca como "de release" (ADR 0007). */
  releaseWorkflow: safeText(100).optional(),
  display: fullModeDisplay.default({
    commitMessages: false,
    branches: false,
    authors: false,
    securityDetails: false,
  }),
});

const manualSource = z.strictObject({
  connector: z.literal('manual'),
});

export const source = z.discriminatedUnion('connector', [githubSource, manualSource]);
export type Source = z.infer<typeof source>;

export const roomOverride = z.strictObject({
  id: localId,
  kind: roomKind,
  name: localizedText(40),
  /** Muebles colocados a mano (ADR 0044). Si faltan, los de su tipo. */
  items: roomItems.optional(),
});

export const agentOverride = z.strictObject({
  id: localId,
  role: agentRole,
  name: safeText(30),
  /** Personaje (ADR 0029). Si falta, el de su papel. */
  look: agentLook.optional(),
  /** Sala donde tiene su puesto. */
  room: localId,
  /**
   * Agente de IA de verdad al que representa (ADR 0045): el nombre de su puesto. Solo lo ve su dueño.
   */
  crew: localId.optional(),
});

/**
 * Id público del proyecto: lo elige el dueño (o se genera al azar), nunca se deriva del
 * repo. Solo dígitos no se admite, para que no pueda coincidir con un `repoId`.
 */
export const projectId = localId.refine((v) => !/^\d+$/.test(v), 'id: no puede ser solo dígitos');

const project = z.strictObject({
  id: projectId,
  name: safeText(60),
  summary: localizedText(400),
  /** Enlaces externos y tecnologías (ADR 0026). */
  links: projectLinks.optional(),
  stack: stack.optional(),
  /** Aspecto de su torre (ADR 0029). */
  tower: towerLook.optional(),
  order: z.number().int().min(0).max(10_000),
  visibility: z.enum(['public', 'hidden']).default('public'),
  preset: presetId,
  /** Qué se ve dentro (ADR 0046). Si falta, lo que diga la ciudad. */
  shows: projectShows.optional(),
  /** Personalización sobre el preset: si falta, se usa la del preset. */
  rooms: z.array(roomOverride).max(LIMITS.roomsPerOffice).optional(),
  agents: z.array(agentOverride).max(LIMITS.agentsPerOffice).optional(),
  sources: z.array(source).max(LIMITS.sourcesPerProject).default([]),
});
export type Project = z.infer<typeof project>;

const reception = z.strictObject({
  enabledIn: z.strictObject({
    full: z.boolean().default(true),
    safe: z.boolean().default(true),
    sim: z.boolean().default(false),
  }),
  /** Si los visitantes ven los nombres de los demás (si no, todos aparecen anónimos). */
  showNames: z.boolean().default(false),
});

const unique = <T>(items: T[], key: (t: T) => string) =>
  new Set(items.map(key)).size === items.length;

export const pageConfigV1 = z
  .strictObject({
    version: z.literal(1),
    page: z.strictObject({
      slug: pageSlug,
      displayName: safeText(60),
      /** Login de GitHub del dueño: lo usa el bloqueo de suplantación en la recepción. */
      ownerLogin: githubLogin,
      title: localizedText(80),
      tagline: localizedText(160).optional(),
      links: pageLinks.optional(),
      /** Lo que enseña el proyector del centro (ADR 0031). Público. */
      cv: cv.optional(),
      theme: pageTheme.default(DEFAULT_THEME),
    }),
    visitors: z.strictObject({
      defaultMode: visitorMode.default('safe'),
      /** Sale en Explorar. Si falta, no: es una decisión explícita (ADR 0037). */
      listed: z.boolean().optional(),
      reception: reception.default({
        enabledIn: { full: true, safe: true, sim: false },
        showNames: false,
      }),
    }),
    projects: z.array(project).max(LIMITS.projects),
  })
  .superRefine((cfg, ctx) => {
    if (!unique(cfg.projects, (p) => p.id)) {
      ctx.addIssue({ code: 'custom', path: ['projects'], message: 'ids de proyecto repetidos' });
    }
    cfg.projects.forEach((p, i) => {
      const rooms = p.rooms ?? [];
      if (!unique(rooms, (r) => r.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['projects', i, 'rooms'],
          message: 'ids de sala repetidos',
        });
      }
      const agents = p.agents ?? [];
      if (!unique(agents, (a) => a.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['projects', i, 'agents'],
          message: 'ids de agente repetidos',
        });
      }
      if (p.rooms) {
        const ids = new Set(rooms.map((r) => r.id));
        agents.forEach((a, j) => {
          if (!ids.has(a.room)) {
            ctx.addIssue({
              code: 'custom',
              path: ['projects', i, 'agents', j, 'room'],
              message: `sala inexistente: ${a.room}`,
            });
          }
        });
      }
    });
  });

export type PageConfigV1 = z.infer<typeof pageConfigV1>;
