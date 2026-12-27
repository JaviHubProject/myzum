import { signalFromVisitorEvent } from '@myzum/engine';
import type { OfficeSignal, SignalCategory, SignalOutcome } from '@myzum/engine';
import type { MyzumEvent, VisitorEvent } from '@myzum/shared';
import { Simulator } from '@myzum/simulator';
import type { Scenario } from '@myzum/simulator';

export type Health = 'ok' | 'running' | 'fail';
export interface Entry {
  category: SignalCategory;
  outcome: SignalOutcome;
  at: number;
  /** Lo que el dueño deja ver de un evento real, ya en una línea. */
  detail?: string;
}
/** `null`: ese proyecto empieza de cero y lo que tuviera a medias ya no cuenta. */
type Listener = (projectId: string, signal: OfficeSignal | null) => void;

const KEEP = 12;
const EVERY_MS = 500;

/** Un evento inventado, como lo vería el modo completo: solo el tipo y el estado. */
const toSignal = (e: MyzumEvent): OfficeSignal =>
  signalFromVisitorEvent({
    mode: 'full',
    projectId: e.projectId,
    kind: e.kind,
    status: e.status,
    at: e.occurredAt,
  });

/** De un evento real, solo lo que ha llegado: el servidor ya ha quitado lo demás (ADR 0002). */
function detailOf(e: VisitorEvent): string | undefined {
  if (e.mode === 'safe') return undefined;
  const parts = [e.workflow, e.ref, e.message && `«${e.message}»`, e.actor && `@${e.actor}`];
  return parts.filter(Boolean).join(' · ') || undefined;
}

/**
 * Lo que pasa en esta visita: actividad inventada, que nace en el navegador (ADR 0005), o la que
 * llega del directo. Nunca las dos: cambiar de una a otra empieza de cero.
 */
export class Activity {
  readonly #projects: readonly string[];
  readonly #listeners = new Set<Listener>();
  readonly #log = new Map<string, Entry[]>();
  readonly #open = new Map<string, Set<SignalCategory>>();
  #simulator: Simulator | null = null;
  #live = false;
  #timer: ReturnType<typeof setInterval> | undefined;
  /** Segundos vividos: con la pestaña oculta no corren. */
  #clock = 0;

  constructor(projects: readonly string[]) {
    this.#projects = projects;
  }

  get on(): boolean {
    return this.#live || this.#simulator !== null;
  }

  /** Lo que se ve es real. */
  get live(): boolean {
    return this.#live;
  }

  /** Empieza a contar lo que llegue con `receive`. */
  startLive(): void {
    this.stop();
    this.#live = true;
    this.#clear();
  }

  /** Un evento real. Los repetidos y los atrasados, que llegan al reconectar, no cuentan. */
  receive(event: VisitorEvent): void {
    if (!this.#live) return;
    const signal = signalFromVisitorEvent(event);
    const last = this.log(event.projectId).find((e) => e.category === signal.category);
    if (last && (event.at < last.at || (event.at === last.at && last.outcome === signal.outcome))) {
      return;
    }
    this.#tell(signal, event.at, detailOf(event));
  }

  start(): void {
    if (this.#simulator) return;
    if (this.#live) {
      this.stop();
      this.#clear();
    }
    const [seed = 1] = crypto.getRandomValues(new Uint32Array(1));
    this.#clock = 0;
    this.#simulator = new Simulator(this.#projects, seed, Date.now());
    this.#timer = setInterval(() => {
      if (document.hidden) return;
      this.#clock += EVERY_MS / 1000;
      this.#pump();
    }, EVERY_MS);
  }

  stop(): void {
    clearInterval(this.#timer);
    this.#simulator = null;
    this.#live = false;
    this.#log.clear();
    this.#open.clear();
  }

  /** Lo que quedase a medias en las oficinas ya no cuenta. */
  #clear(): void {
    for (const id of this.#projects) for (const listener of this.#listeners) listener(id, null);
  }

  /** Provoca una historia en un proyecto. */
  play(projectId: string, scenario: Scenario): void {
    // Una historia nueva empieza de cero: lo que quedase a medias ya no se va a cerrar.
    this.#open.delete(projectId);
    if (this.#simulator) for (const listener of this.#listeners) listener(projectId, null);
    this.#simulator?.play(projectId, scenario, this.#clock);
    this.#pump();
  }

  #pump(): void {
    for (const { event } of this.#simulator?.advance(this.#clock) ?? []) {
      this.#tell(toSignal(event), event.occurredAt);
    }
  }

  #tell(signal: OfficeSignal, at: number, detail?: string): void {
    const { projectId, category, outcome } = signal;
    const log = this.#log.get(projectId) ?? [];
    const entry: Entry = { category, outcome, at, ...(detail && { detail }) };
    this.#log.set(projectId, [entry, ...log].slice(0, KEEP));
    const open = this.#open.get(projectId) ?? new Set();
    if (outcome === 'fail') open.add(category);
    // Un build en verde arregla los tests rotos; una alerta solo la cierra su resolución.
    else if (outcome === 'ok') {
      for (const c of [...open])
        if ((c === 'security') === (category === 'security')) open.delete(c);
    }
    this.#open.set(projectId, open);
    for (const listener of this.#listeners) listener(projectId, signal);
  }

  log(projectId: string): readonly Entry[] {
    return this.#log.get(projectId) ?? [];
  }

  /** `null`: es el directo y de ese proyecto aún no ha llegado nada. No se inventa un "en verde". */
  health(projectId: string): Health | null {
    if (this.#live && !this.log(projectId).length) return null;
    if (this.#open.get(projectId)?.size) return 'fail';
    return this.log(projectId)[0]?.outcome === 'running' ? 'running' : 'ok';
  }

  /** Avisa de cada señal. Devuelve cómo dejar de escuchar. */
  listen(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }
}
