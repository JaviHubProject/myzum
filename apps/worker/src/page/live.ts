import {
  CLOSE_BAD_MESSAGE,
  CLOSE_NOT_VALID,
  LIVE_PROTOCOL,
  PING,
  PONG,
  PROTOCOL_VERSION,
  serverMessageFor,
} from '@myzum/shared';
import type { CrewMember, Invite, InviteMode, ServerMessage, VisitorEvent } from '@myzum/shared';

/** Conexiones a la vez por página y por código: un código filtrado no puede dejar fuera al resto. */
export const MAX_SOCKETS = 60;
export const MAX_SOCKETS_PER_INVITE = 20;

/** Lo que se recuerda de cada conexión aunque la página hiberne (ADR 0006). */
interface Seat {
  mode: InviteMode;
  until: number;
}
const seatOf = (ws: WebSocket) => ws.deserializeAttachment() as Seat | null;

/**
 * Las conexiones en directo de una página. Solo entra quien trae un código, con el modo de ese
 * código: no hay forma de estar conectado en simulación, así que a ella le llegan 0 mensajes
 * (ADR 0005).
 */
export class Live {
  readonly #ctx: DurableObjectState;
  constructor(ctx: DurableObjectState) {
    this.#ctx = ctx;
  }

  /** `null` si no caben más. */
  open(
    invite: Invite,
    seen: readonly VisitorEvent[],
    crew: readonly CrewMember[],
    now: number,
  ): Response | null {
    this.expire(now);
    // Solo cuentan las abiertas: a quien no contesta al cierre no se le guarda el sitio.
    const count = (tag?: string) =>
      this.#ctx.getWebSockets(tag).filter((ws) => ws.readyState === WebSocket.OPEN).length;
    if (count() >= MAX_SOCKETS || count(invite.id) >= MAX_SOCKETS_PER_INVITE) return null;
    const { 0: client, 1: server } = new WebSocketPair();
    // El latido se contesta sin despertar a la página.
    this.#ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    this.#ctx.acceptWebSocket(server, [invite.id]);
    server.serializeAttachment({ mode: invite.mode, until: invite.expiresAt } satisfies Seat);
    const { mode } = invite;
    send(server, mode, {
      type: 'hello',
      protocol: PROTOCOL_VERSION,
      mode,
      receptionEnabled: false,
    });
    for (const event of seen) send(server, mode, { type: 'event', event } as ServerMessage);
    for (const member of crew) send(server, mode, { type: 'crew', member });
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { 'Sec-WebSocket-Protocol': LIVE_PROTOCOL },
    });
  }

  /**
   * Cuenta algo a quien mira en ese modo. A quien tiene el código caducado no se le dice nada, ni
   * siquiera adiós: cerrar aquí le contaría que acaba de pasar algo (T10).
   */
  tell(events: readonly VisitorEvent[], now: number): void {
    if (!events.length) return;
    for (const ws of this.#ctx.getWebSockets()) {
      const seat = seatOf(ws);
      if (!seat || seat.until <= now) continue;
      for (const event of events) {
        if (event.mode === seat.mode) {
          send(ws, seat.mode, { type: 'event', event } as ServerMessage);
        }
      }
    }
  }

  /** El equipo de agentes. En el modo seguro no: la hora exacta diría cuándo trabaja su dueño (T10). */
  tellCrew(members: readonly CrewMember[], now: number): void {
    for (const ws of this.#ctx.getWebSockets()) {
      const seat = seatOf(ws);
      if (seat?.mode !== 'full' || seat.until <= now) continue;
      for (const member of members) send(ws, 'full', { type: 'crew', member });
    }
  }

  /** Cierra las de códigos caducados. Nunca al recibir un evento. */
  expire(now: number): void {
    for (const ws of this.#ctx.getWebSockets()) {
      if ((seatOf(ws)?.until ?? 0) <= now) ws.close(CLOSE_NOT_VALID);
    }
  }

  /** Cierra las de un código anulado o, sin decir cuál, todas. */
  close(inviteId?: string): void {
    for (const ws of this.#ctx.getWebSockets(inviteId)) ws.close(CLOSE_NOT_VALID);
  }
}

/** Todo lo que sale pasa por el esquema estricto del modo de SU conexión (ADR 0002). */
function send(ws: WebSocket, mode: InviteMode, message: ServerMessage): void {
  const checked = serverMessageFor[mode].safeParse(message);
  if (!checked.success) {
    console.error('live_message_invalid', {});
    return;
  }
  try {
    ws.send(JSON.stringify(checked.data));
  } catch {
    // Se ha ido entre medias.
  }
}

/** Quien visita solo puede latir: cualquier otra cosa cierra la conexión. */
export const refuseMessage = (ws: WebSocket): void => ws.close(CLOSE_BAD_MESSAGE);
