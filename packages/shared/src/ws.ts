import { z } from 'zod';
import { crewMember } from './crew.ts';
import { githubLogin } from './ids.ts';
import { visitorMode } from './modes.ts';
import type { VisitorMode } from './modes.ts';
import { safeText } from './text.ts';
import { fullVisitorEvent, safeVisitorEvent } from './visitor.ts';

/** Versión del protocolo de tiempo real; el cliente se desconecta si no la entiende. */
export const PROTOCOL_VERSION = 1;

/** Solo emotes predefinidos: no hay chat libre. */
export const EMOTES = ['wave', 'clap', 'thumbsUp'] as const;
export const emote = z.enum(EMOTES);
export type Emote = z.infer<typeof emote>;

/** Máximo de personajes de visitante que se dibujan; el resto se resume en "+N". */
export const MAX_VISIBLE_VISITORS = 20;

/** Identificador opaco de una conexión: aleatorio, sin relación con IP ni cuenta. */
const presenceId = z.string().regex(/^[A-Za-z0-9_-]{8,24}$/);

/**
 * Cómo se muestra un visitante. Nunca incluye IP, ubicación ni user-agent. Los nombres
 * libres son "no verificados"; solo el login de GitHub lleva insignia de verificado.
 */
export const visitorLabel = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('anon'),
    animal: z.string().max(30),
    n: z.number().int().min(1).max(99),
  }),
  z.strictObject({ kind: z.literal('named'), name: safeText(24, 2), verified: z.literal(false) }),
  z.strictObject({ kind: z.literal('github'), login: githubLogin, verified: z.literal(true) }),
]);
export type VisitorLabel = z.infer<typeof visitorLabel>;

const visitorPublic = z.strictObject({ id: presenceId, label: visitorLabel });

const hello = z.strictObject({
  type: z.literal('hello'),
  protocol: z.literal(PROTOCOL_VERSION),
  mode: visitorMode,
  receptionEnabled: z.boolean(),
});
const presenceSnapshot = z.strictObject({
  type: z.literal('presence.snapshot'),
  visible: z.array(visitorPublic).max(MAX_VISIBLE_VISITORS),
  total: z.number().int().nonnegative(),
  you: presenceId,
});
const presenceJoin = z.strictObject({ type: z.literal('presence.join'), visitor: visitorPublic });
const presenceLeave = z.strictObject({ type: z.literal('presence.leave'), id: presenceId });
const presenceEmote = z.strictObject({ type: z.literal('presence.emote'), id: presenceId, emote });
const degrade = z.strictObject({
  type: z.literal('degrade'),
  to: z.literal('polling'),
  retryAfterSec: z.number().int().min(10).max(3600),
});
const fullEventMsg = z.strictObject({ type: z.literal('event'), event: fullVisitorEvent });
/** Un agente de IA de su dueño (ADR 0045). Solo existe en el modo completo: en el seguro delataría la hora. */
const crewMsg = z.strictObject({ type: z.literal('crew'), member: crewMember });
const safeEventMsg = z.strictObject({ type: z.literal('event'), event: safeVisitorEvent });

const common = [
  hello,
  presenceSnapshot,
  presenceJoin,
  presenceLeave,
  presenceEmote,
  degrade,
] as const;

/**
 * Esquema de los mensajes que puede recibir un socket según su modo. El servidor valida
 * cada mensaje con el esquema de SU socket antes de enviarlo: en simulación ni siquiera
 * existe el tipo `event` (ADR 0005).
 */
export const serverMessageFor = {
  full: z.discriminatedUnion('type', [...common, fullEventMsg, crewMsg]),
  safe: z.discriminatedUnion('type', [...common, safeEventMsg]),
  sim: z.discriminatedUnion('type', [...common]),
} as const satisfies Record<VisitorMode, z.ZodType>;

export type ServerMessage<M extends VisitorMode = VisitorMode> = z.infer<
  (typeof serverMessageFor)[M]
>;

/** Lo único que un visitante puede enviar: un emote predefinido. */
export const clientMessage = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('emote'), emote }),
]);
export type ClientMessage = z.infer<typeof clientMessage>;

/** Tamaño máximo de un mensaje del cliente (bytes): se descarta antes de parsear. */
export const MAX_CLIENT_MESSAGE_BYTES = 256;
