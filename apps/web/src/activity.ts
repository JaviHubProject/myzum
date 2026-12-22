import { signalFromVisitorEvent } from '@myzum/engine';
import type { OfficeSignal, SignalCategory, SignalOutcome } from '@myzum/engine';
import type { MyzumEvent } from '@myzum/shared';
import { Simulator } from '@myzum/simulator';
import type { Scenario } from '@myzum/simulator';

export type Health = 'ok' | 'running' | 'fail';
export interface Entry {
  category: SignalCategory;
  outcome: SignalOutcome;
  at: number;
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

/**
 * Actividad del modo simulación en esta visita. Todo ocurre en el navegador (ADR 0005): se
 * enciende al elegir "Simulación" y se apaga, sin dejar rastro, al salir.
 */
export class Activity {
  readonly #projects: readonly string[];
  readonly #listeners = new Set<Listener>();
  readonly #log = new Map<string, Entry[]>();
  readonly #open = new Map<string, Set<SignalCategory>>();
  #simulator: Simulator | null = null;
  #timer: ReturnType<typeof setInterval> | undefined;
  /** Segundos vividos: con la pestaña oculta no corren. */
  #clock = 0;

  constructor(projects: readonly string[]) {
    this.#projects = projects;
  }

  get on(): boolean {
    return this.#simulator !== null;
  }

  start(): void {
    if (this.#simulator) return;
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
    this.#log.clear();
    this.#open.clear();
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
      const signal = toSignal(event);
      const { projectId, category, outcome } = signal;
      const log = this.#log.get(projectId) ?? [];
      this.#log.set(
        projectId,
        [{ category, outcome, at: event.occurredAt }, ...log].slice(0, KEEP),
      );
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
  }

  log(projectId: string): readonly Entry[] {
    return this.#log.get(projectId) ?? [];
  }

  health(projectId: string): Health {
    if (this.#open.get(projectId)?.size) return 'fail';
    return this.log(projectId)[0]?.outcome === 'running' ? 'running' : 'ok';
  }

  /** Avisa de cada señal. Devuelve cómo dejar de escuchar. */
  listen(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }
}
