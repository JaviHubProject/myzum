import { z } from 'zod';
import { projectId } from './config/v1.ts';
import { epochMs, localId, pageSlug, randomId } from './ids.ts';
import { roomKind } from './presets.ts';
import { inviteCode } from './invite.ts';
import { safeText } from './text.ts';

/**
 * El equipo de agentes de IA de un proyecto, en directo (ADR 0045). Es todo lo que puede decirse de un
 * agente: nunca lo que se le ha pedido, lo que contesta, órdenes, código ni nombres de archivo.
 */

/** El puesto de un agente: `jefe` es la sesión principal; los demás, el nombre de su subagente. */
export const crewPost = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, 'puesto: a-z, 0-9 y guiones');

export const CREW_DOING = [
  'thinking',
  'reading',
  'writing',
  'running',
  'searching',
  'delegating',
] as const;
export const crewDoing = z.enum(CREW_DOING);
export type CrewDoing = z.infer<typeof crewDoing>;
export const CREW_STATES = ['working', 'waiting', 'trouble', 'done'] as const;
export const crewState = z.enum(CREW_STATES);
export type CrewState = z.infer<typeof crewState>;

/** Lo que manda el equipo de quien trabaja. Un campo de más se rechaza. */
export const crewBeat = z.strictObject({
  /** La dirección de su ciudad: con la huella copiada en otra página, el aviso no vale. */
  page: pageSlug,
  post: crewPost,
  /** Al azar, uno por encargo: distingue a dos agentes del mismo puesto. */
  run: z.string().regex(/^[\w-]{8,40}$/),
  doing: crewDoing,
  state: crewState,
  /** Título corto del encargo, solo si su dueño lo ha activado en su equipo. */
  title: safeText(60).optional(),
});
export type CrewBeat = z.infer<typeof crewBeat>;
export const MAX_BEAT_BYTES = 1024;

/** Lo que ve quien tiene un código con detalle: qué personaje, qué hace y cómo le va. */
export const crewMember = z.strictObject({
  projectId,
  agent: localId,
  doing: crewDoing,
  state: crewState,
  at: epochMs,
  title: safeText(60).optional(),
});
export type CrewMember = z.infer<typeof crewMember>;
/** Sin noticias en este rato, el agente deja de estar trabajando. */
export const CREW_QUIET_MS = 10 * 60 * 1000;

/** Las IA que saben contar qué hacen: todas pueden ejecutar una orden en cada paso (ADR 0052). */
export const CREW_AIS = ['claude', 'codex', 'cursor', 'gemini', 'copilot'] as const;
export const crewAi = z.enum(CREW_AIS);
export type CrewAi = z.infer<typeof crewAi>;

/** Una llave de equipo. Se crea donde trabaja y aquí solo llega su huella, el SHA-256. */
export const crewKey = z.strictObject({ id: randomId, projectId, ai: crewAi, createdAt: epochMs });
export type CrewKey = z.infer<typeof crewKey>;
export const MAX_CREW_KEYS = 20;

/** Lo que pide su dueño para conectar un edificio: un código que vale una vez y un rato. */
export const newCrewCode = z.strictObject({ projectId, ai: crewAi });
export const CREW_CODE_MS = 15 * 60 * 1000;
/** Lo que manda el equipo con ese código: la huella de la llave que acaba de crear. */
export const crewLink = z.strictObject({
  code: inviteCode,
  hash: z.string().regex(/^[0-9a-f]{64}$/),
});

/** Departamentos, no piezas del proyecto (ADR 0053). Su dueño puede añadir más a mano. */
export const MAX_OFFICE_ROOMS = 6;
/** El comedor y la recepción ya están: no se proponen. */
const workKind = roomKind.exclude(['kitchen', 'reception']);

/**
 * La oficina que propone la IA de un proyecto (ADR 0051, 0052). De lo que mande solo se guarda esto, y
 * no se publica: espera a que su dueño lo vea en el editor.
 */
export const officePlan = z.object({
  about: z.object({ es: safeText(400), en: safeText(400).optional() }).optional(),
  stack: z.array(safeText(24)).max(8).optional(),
  rooms: z
    .array(z.object({ kind: workKind, es: safeText(40), en: safeText(40).optional() }))
    .min(1)
    .max(MAX_OFFICE_ROOMS),
  team: z
    .array(z.object({ id: safeText(80), name: safeText(30), room: safeText(40) }))
    .max(12)
    .optional(),
});
export type OfficePlan = z.infer<typeof officePlan>;
export const newOfficePlan = z.strictObject({ page: pageSlug, plan: officePlan });
export const MAX_PLAN_BYTES = 16_384;
export interface WaitingPlan {
  projectId: string;
  plan: OfficePlan;
}
