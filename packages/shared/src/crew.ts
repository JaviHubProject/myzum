import { z } from 'zod';
import { projectId } from './config/v1.ts';
import { epochMs, localId, pageSlug, randomId } from './ids.ts';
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

/** Una llave de equipo. Se crea donde trabaja y aquí solo llega su huella, el SHA-256. */
export const newCrewKey = z.strictObject({ projectId, hash: z.string().regex(/^[0-9a-f]{64}$/) });
export const MAX_CREW_KEYS = 20;
export const crewKey = z.strictObject({ id: randomId, projectId, createdAt: epochMs });
export type CrewKey = z.infer<typeof crewKey>;
