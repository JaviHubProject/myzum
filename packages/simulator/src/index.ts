import { createRng } from '@myzum/engine/core';
import type { Rng } from '@myzum/engine/core';
import type { EventKind, EventStatus, MyzumEvent } from '@myzum/shared';

/** Historias que sabe contar el simulador. */
export const SCENARIOS = ['ship', 'broken', 'alert', 'release', 'flaky'] as const;
export type Scenario = (typeof SCENARIOS)[number];

type Step = readonly [kind: EventKind, status: EventStatus, seconds: number];

/**
 * Cada historia, paso a paso, con lo que tarda en llegar cada evento desde el anterior. Todas
 * acaban bien: una oficina que se queda rota para siempre no cuenta nada.
 */
export const STORIES: Record<Scenario, readonly Step[]> = {
  ship: [
    ['ci.run', 'in_progress', 0],
    ['ci.check', 'in_progress', 6],
    ['ci.check', 'success', 6],
    ['deploy', 'in_progress', 4],
    ['deploy', 'success', 7],
  ],
  broken: [
    ['ci.run', 'in_progress', 0],
    ['ci.check', 'failure', 7],
    ['ci.run', 'in_progress', 14],
    ['ci.check', 'success', 8],
  ],
  alert: [
    ['security.alert', 'opened', 0],
    ['ci.run', 'in_progress', 12],
    ['ci.check', 'success', 7],
    ['security.alert', 'resolved', 3],
  ],
  release: [
    ['deploy', 'in_progress', 0],
    ['deploy', 'success', 7],
    ['release.published', 'success', 3],
  ],
  flaky: [
    ['ci.run', 'in_progress', 0],
    ['ci.run', 'cancelled', 5],
    ['ci.run', 'in_progress', 4],
    ['ci.run', 'success', 8],
  ],
};

/** Con qué frecuencia sale cada una: lo normal es que las cosas vayan bien. */
const WEIGHTS: Record<Scenario, number> = { ship: 5, flaky: 2, broken: 2, release: 1, alert: 1 };
/** Media, en segundos, entre el final de una historia y el principio de la siguiente. */
export const MEAN_GAP = 9;
const TICK_MS = 1000;

export interface SimulatedEvent {
  /** Segundos desde que empezó la simulación. */
  at: number;
  event: MyzumEvent;
}

interface Pending {
  at: number;
  project: number;
  steps: readonly Step[];
  index: number;
}

/**
 * Actividad inventada para el modo simulación (ADR 0005). Es pura: misma semilla y mismas
 * llamadas, mismos eventos. No mira el reloj ni la red, y no genera visitantes (T29).
 */
export class Simulator {
  readonly #rng: Rng;
  readonly #projects: readonly string[];
  readonly #epoch: number;
  readonly #queue: Pending[] = [];
  #nextStory: number;
  #count = 0;

  /** `epoch`: hora que llevarán los eventos al empezar; solo sirve para enseñarla. */
  constructor(projects: readonly string[], seed: number, epoch: number) {
    this.#projects = projects;
    this.#rng = createRng(seed);
    this.#epoch = Math.floor(epoch);
    this.#nextStory = 1.5;
  }

  /** Empieza una historia en un proyecto. Si ya hay otra en marcha allí, la sustituye. */
  play(projectId: string, scenario: Scenario, now: number): void {
    const project = this.#projects.indexOf(projectId);
    if (project < 0) return;
    for (let i = this.#queue.length - 1; i >= 0; i--) {
      if (this.#queue[i]?.project === project) this.#queue.splice(i, 1);
    }
    this.#queue.push({ at: now, project, steps: STORIES[scenario], index: 0 });
  }

  /** Eventos que ocurren hasta el segundo `now`, en orden. */
  advance(now: number): SimulatedEvent[] {
    const out: SimulatedEvent[] = [];
    if (!this.#projects.length) return out;
    for (;;) {
      const next = this.#queue.reduce<Pending | null>((a, b) => (a && a.at <= b.at ? a : b), null);
      if (this.#nextStory <= now && (!next || this.#nextStory <= next.at)) {
        this.#begin(this.#nextStory);
        continue;
      }
      if (!next || next.at > now) return out;
      const step = next.steps[next.index];
      if (step) out.push({ at: next.at, event: this.#event(next, step) });
      const following = next.steps[++next.index];
      if (following) next.at += following[2] * (0.75 + this.#rng.next() * 0.5);
      else this.#queue.splice(this.#queue.indexOf(next), 1);
    }
  }

  /** Una historia al azar en un proyecto que esté tranquilo. */
  #begin(at: number): void {
    this.#nextStory = at + 2 + this.#rng.exp(MEAN_GAP);
    const busy = new Set(this.#queue.map((p) => p.project));
    const quiet = this.#projects.map((_, i) => i).filter((i) => !busy.has(i));
    if (!quiet.length) return;
    const project = this.#rng.pick(quiet);
    const total = SCENARIOS.reduce((n, s) => n + WEIGHTS[s], 0);
    let roll = this.#rng.next() * total;
    const scenario = SCENARIOS.find((s) => (roll -= WEIGHTS[s]) < 0) ?? 'ship';
    this.#queue.push({ at, project, steps: STORIES[scenario], index: 0 });
  }

  #event(pending: Pending, [kind, status]: Step): MyzumEvent {
    const when = this.#epoch + Math.round(pending.at * TICK_MS);
    // Sin rama, autor, commit ni mensaje: nada que se pueda confundir con algo real.
    return {
      id: `sim-${String(++this.#count).padStart(10, '0')}`,
      projectId: this.#projects[pending.project] ?? '',
      connector: 'manual',
      kind,
      status,
      occurredAt: when,
      receivedAt: when,
    };
  }
}
