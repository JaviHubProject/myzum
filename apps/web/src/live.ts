import type { CrewMember, LiveState, VisitorEvent } from '@myzum/shared';

/**
 * Copias de `@myzum/shared` (invite.ts), que no se importa para no traerse zod al navegador. Un test
 * comprueba que son las mismas.
 */
export const LIVE = { protocol: 'myzum.v1', notValid: 4401, ping: 'ping', pong: 'pong' } as const;
const CODE = /^[\w-]{43}$/;

/** El código de lo que alguien pega: suelto o dentro de su enlace. */
export function codeIn(text: string): string | null {
  const [, tail = ''] = /(?:^|#k=)([^#]*)$/.exec(text.trim()) ?? [];
  return CODE.test(tail) ? tail : null;
}

const keyOf = (slug: string) => `myzum:code:${slug}`;
/** Dura lo que la pestaña: en un ordenador compartido no se queda guardado. */
export function savedCode(slug: string): string | null {
  try {
    return codeIn(sessionStorage.getItem(keyOf(slug)) ?? '');
  } catch {
    return null;
  }
}
/** Al salir de la cuenta: en un ordenador compartido no queda con qué mirar ninguna ciudad. */
export function dropCodes(): void {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(keyOf(''))) sessionStorage.removeItem(key);
    }
  } catch {
    // Sin almacenamiento no hay nada que borrar.
  }
}
export function saveCode(slug: string, code: string | null): void {
  try {
    if (code === null) sessionStorage.removeItem(keyOf(slug));
    else sessionStorage.setItem(keyOf(slug), code);
  } catch {
    // Sin almacenamiento, el código dura lo que la visita.
  }
}

/** Cómo va la conexión. `refused`: el código no vale o ha dejado de valer. */
export type LinkState = 'connecting' | 'live' | 'waiting' | 'refused';

export type Answer = { ok: true; state: LiveState } | { ok: false; refused: boolean };

/** Pregunta por un código. Va en el cuerpo: nunca en la dirección (ADR 0004). */
export async function askLive(
  slug: string,
  code: string,
  get: typeof fetch = fetch,
): Promise<Answer> {
  try {
    const res = await get(`/api/p/${slug}/live`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    if (res.ok) return { ok: true, state: (await res.json()) as LiveState };
    return { ok: false, refused: res.status === 403 || res.status === 404 };
  } catch {
    return { ok: false, refused: false };
  }
}

const BEAT_MS = 45_000;
const FIRST_WAIT_MS = 2000;
const MOST_WAIT_MS = 60_000;

export interface LiveOptions {
  slug: string;
  code: string;
  /** Cuánto detalle da este código. */
  onMode: (mode: LiveState['now']['mode']) => void;
  onEvent: (event: VisitorEvent) => void;
  /** Un agente de IA de su dueño cuenta qué hace (ADR 0045). */
  onCrew: (member: CrewMember) => void;
  onState: (state: LinkState) => void;
}

/**
 * El directo de una página. Si se corta, pregunta cómo está todo y lo vuelve a intentar cada vez más
 * despacio, hasta una vez por minuto: así sigue al día aunque no haya sitio para otra conexión.
 */
export class LiveLink {
  readonly #o: LiveOptions;
  #socket: WebSocket | null = null;
  #wait = FIRST_WAIT_MS;
  #retry: ReturnType<typeof setTimeout> | undefined;
  #beat: ReturnType<typeof setInterval> | undefined;
  #until = Infinity;
  #heard = true;
  #closed = false;

  constructor(o: LiveOptions) {
    this.#o = o;
  }

  async start(): Promise<void> {
    if (this.#closed) return;
    const answer = await askLive(this.#o.slug, this.#o.code);
    // Puede haber cambiado mientras contestaba: `stop()` se llama desde fuera.
    if (this.#stopped()) return;
    if (!answer.ok) return answer.refused ? this.#refuse() : this.#later();
    this.#until = answer.state.until;
    this.#o.onMode(answer.state.now.mode);
    for (const event of answer.state.now.events) this.#o.onEvent(event);
    for (const member of answer.state.crew ?? []) this.#o.onCrew(member);
    this.#open();
  }

  stop(): void {
    this.#closed = true;
    clearTimeout(this.#retry);
    clearInterval(this.#beat);
    this.#socket?.close();
    this.#socket = null;
  }

  #stopped = () => this.#closed;

  #refuse(): void {
    this.stop();
    this.#o.onState('refused');
  }

  #later(): void {
    clearInterval(this.#beat);
    this.#socket = null;
    this.#o.onState('waiting');
    this.#retry = setTimeout(() => void this.start(), this.#wait);
    this.#wait = Math.min(this.#wait * 2, MOST_WAIT_MS);
  }

  #open(): void {
    const { slug, code } = this.#o;
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    const socket = new WebSocket(`${scheme}://${location.host}/api/p/${slug}/live`, [
      LIVE.protocol,
      code,
    ]);
    this.#socket = socket;
    socket.addEventListener('message', (e) => {
      this.#heard = true;
      if (typeof e.data !== 'string' || e.data === LIVE.pong) return;
      const message = JSON.parse(e.data) as {
        type: string;
        event?: VisitorEvent;
        member?: CrewMember;
      };
      if (message.type === 'hello') {
        this.#wait = FIRST_WAIT_MS;
        this.#o.onState('live');
      } else if (message.type === 'event' && message.event) this.#o.onEvent(message.event);
      else if (message.type === 'crew' && message.member) this.#o.onCrew(message.member);
    });
    socket.addEventListener('close', (e) => {
      if (this.#closed || this.#socket !== socket) return;
      if (e.code === LIVE.notValid) this.#refuse();
      else this.#later();
    });
    this.#heard = true;
    clearInterval(this.#beat);
    this.#beat = setInterval(() => {
      if (Date.now() >= this.#until) return this.#refuse();
      // No ha contestado al último latido: la conexión está muerta aunque nadie lo haya dicho.
      if (!this.#heard) return socket.close();
      this.#heard = false;
      if (socket.readyState === WebSocket.OPEN) socket.send(LIVE.ping);
    }, BEAT_MS);
  }
}
