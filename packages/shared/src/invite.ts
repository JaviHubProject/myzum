import { z } from 'zod';
import { crewMember } from './crew.ts';
import { epochMs, randomId } from './ids.ts';
import { fullSnapshot, safeSnapshot } from './snapshot.ts';
import { safeText } from './text.ts';

/**
 * Códigos de invitado (ADR 0004, 0035): lo único que deja ver eventos reales. El código solo lo
 * conocen quien lo crea y quien lo recibe; el servidor guarda su SHA-256.
 */
export const inviteCode = z.string().regex(/^[\w-]{43}$/, 'código de 256 bits en base64url');
/** SHA-256 en hexadecimal de un código. */
export const inviteHash = z.string().regex(/^[0-9a-f]{64}$/);

/** Lo que puede ver un invitado. La simulación no necesita código. */
export const inviteMode = z.enum(['full', 'safe']);
export type InviteMode = z.infer<typeof inviteMode>;

/** Todos caducan. */
export const INVITE_DAYS = [1, 7, 30, 90] as const;
export const MAX_INVITES = 20;

/** Lo que pide el dueño. */
export const newInvite = z.strictObject({
  label: safeText(40),
  mode: inviteMode,
  days: z.union(INVITE_DAYS.map((d) => z.literal(d))),
});
export type NewInvite = z.infer<typeof newInvite>;

/** Lo que ve su dueño después: el código no vuelve a salir. */
export const invite = z.strictObject({
  id: randomId,
  label: safeText(40),
  mode: inviteMode,
  createdAt: epochMs,
  expiresAt: epochMs,
});
export type Invite = z.infer<typeof invite>;

export const liveRequest = z.strictObject({ code: inviteCode });

/** Respuesta a un código que vale: hasta cuándo, y cómo está cada proyecto. */
export const liveState = z.strictObject({
  until: epochMs,
  now: z.discriminatedUnion('mode', [fullSnapshot, safeSnapshot]),
  /** El equipo de agentes, solo con detalle (ADR 0045). */
  crew: z.array(crewMember).optional(),
});
export type LiveState = z.infer<typeof liveState>;

/** El navegador no deja poner cabeceras en un WebSocket: el código va como segundo subprotocolo. */
export const LIVE_PROTOCOL = 'myzum.v1';
/** Por qué cierra el servidor un directo. */
export const CLOSE_NOT_VALID = 4401;
export const CLOSE_BAD_MESSAGE = 4400;
/** Lo único que manda el navegador, para saber que sigue habiendo alguien al otro lado. */
export const PING = 'ping';
export const PONG = 'pong';
