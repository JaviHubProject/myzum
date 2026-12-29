import { signalFromVisitorEvent } from '@myzum/engine';
import type { OfficeSignal, SignalCategory, SignalOutcome } from '@myzum/engine';
import type { CrewMember, MyzumEvent, Stage, VisitorEvent } from '@myzum/shared';
import { Simulator } from '@myzum/simulator';
import type { Scenario } from '@myzum/simulator';
import type { Look } from './modes.ts';

export type Health = 'ok' | 'running' | 'fail';
export interface Entry {
  category: SignalCategory;
  outcome: SignalOutcome;
  at: number;
  stage?: Stage;
  /** De un evento real, solo lo que su dueño deja ver. */
  workflow?: string;
  /** Trabajo dentro de ese workflow (ADR 0049). */
  job?: string;
  ref?: string;
  sha?: string;
  message?: string;
  actor?: string;
}
type Told = Pick<Entry, 'stage' | 'workflow' | 'job' | 'ref' | 'sha' | 'message' | 'actor'>;
/** `null`: ese proyecto empieza de cero y lo que tuviera a medias ya no cuenta. */
type Listener = (projectId: string, signal: OfficeSignal | null) => void;

/** Copia de `CREW_QUIET_MS` (`@myzum/shared`), que no se importa para no traerse zod. */
export const CREW_QUIET_MS = 10 * 60 * 1000;
const KEEP = 40;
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
function toldBy(e: VisitorEvent): Told {
  if (e.mode === 'safe') return {};
  const { stage, workflow, job, ref, sha, message, actor } = e;
  return {
    ...(stage && { stage }),
    ...(workflow && { workflow }),
    ...(job && { job }),
    ...(ref && { ref }),
    ...(sha && { sha }),
    ...(message && { message }),
    ...(actor && { actor }),
  };
}

/** Lo que se sabe de un evento, en una línea. */
export const detailOf = (e: Entry): string =>
  [e.workflow, e.job, e.ref, e.message && `«${e.message}»`, e.actor && `@${e.actor}`]
    .filter(Boolean)
    .join(' · ');

/**
 * Lo que pasa en cada edificio en esta visita: actividad inventada, que nace en el navegador (ADR 0005),
 * o la que llega del directo. En un mismo edificio nunca las dos: al cambiar, empieza de cero.
 */
export class Activity {
  readonly #projects: readonly string[];
  readonly #listeners = new Set<Listener>();
  readonly #crewListeners = new Set<(member: CrewMember) => void>();
  readonly #log = new Map<string, Entry[]>();
  /** Lo que está roto, por workflow o, si no se sabe, por clase. */
  readonly #open = new Map<string, Map<string, SignalCategory>>();
  readonly #crew = new Map<string, CrewMember>();
  #simulator: Simulator | null = null;
  #looks: ReadonlyMap<string, Look> = new Map();
  #timer: ReturnType<typeof setInterval> | undefined;
  /** Segundos vividos: con la pestaña oculta no corren. */
  #clock = 0;

  constructor(projects: readonly string[]) {
    this.#projects = projects;
  }

  /** Se cuenta algo de ese edificio, real o no. */
  on(projectId: string): boolean {
    return (this.#looks.get(projectId) ?? 'calm') !== 'calm';
  }

  /** Lo que se ve en ese edificio es real. */
  live(projectId: string): boolean {
    return this.#looks.get(projectId) === 'live';
  }

  /** Cómo se mira cada edificio. Los que cambian empiezan de cero; los demás siguen como estaban. */
  watch(looks: ReadonlyMap<string, Look>): void {
    const invented = (from: ReadonlyMap<string, Look>) =>
      this.#projects.filter((id) => from.get(id) === 'sim');
    const [was, now] = [invented(this.#looks), invented(looks)];
    const same = was.join() === now.join();
    const changed = this.#projects.filter(
      (id) => looks.get(id) !== this.#looks.get(id) || (!same && looks.get(id) === 'sim'),
    );
    this.#looks = new Map(looks);
    for (const id of changed) {
      this.#log.delete(id);
      this.#open.delete(id);
      for (const [key, m] of this.#crew) if (m.projectId === id) this.#crew.delete(key);
    }
    if (!same) this.#invent(now);
    for (const id of changed) for (const listener of this.#listeners) listener(id, null);
  }

  /** El simulador solo sabe de los edificios que van en simulado. */
  #invent(projects: readonly string[]): void {
    clearInterval(this.#timer);
    this.#simulator = null;
    if (!projects.length) return;
    const [seed = 1] = crypto.getRandomValues(new Uint32Array(1));
    this.#clock = 0;
    this.#simulator = new Simulator(projects, seed, Date.now());
    this.#timer = setInterval(() => {
      if (document.hidden) return;
      this.#clock += EVERY_MS / 1000;
      this.#pump();
    }, EVERY_MS);
  }

  /** Un evento real. Los repetidos y los atrasados, que llegan al reconectar, no cuentan. */
  receive(event: VisitorEvent): void {
    if (!this.live(event.projectId)) return;
    const signal = signalFromVisitorEvent(event);
    const told = toldBy(event);
    // El mismo paso del mismo cambio: otro workflow va por su cuenta.
    const last = this.log(event.projectId).find(
      (e) =>
        e.category === signal.category &&
        e.stage === told.stage &&
        e.workflow === told.workflow &&
        e.job === told.job &&
        e.sha === told.sha,
    );
    if (last && (event.at < last.at || (event.at === last.at && last.outcome === signal.outcome))) {
      return;
    }
    this.#tell(signal, event.at, told);
  }

  /** Un agente de IA de verdad cuenta qué hace. Lo atrasado, que llega al reconectar, no cuenta. */
  meet(member: CrewMember): void {
    if (!this.live(member.projectId)) return;
    const key = `${member.projectId}/${member.agent}`;
    if (member.at < (this.#crew.get(key)?.at ?? 0)) return;
    this.#crew.set(key, member);
    for (const listener of this.#crewListeners) listener(member);
  }

  /** El equipo de un proyecto, ahora: quien lleva mucho callado ya no está trabajando. */
  crew(projectId: string, now = Date.now()): CrewMember[] {
    return [...this.#crew.values()].filter(
      (m) => m.projectId === projectId && now - m.at < CREW_QUIET_MS,
    );
  }

  /** Avisa de cada noticia del equipo. Devuelve cómo dejar de escuchar. */
  listenCrew(listener: (member: CrewMember) => void): () => void {
    this.#crewListeners.add(listener);
    return () => void this.#crewListeners.delete(listener);
  }

  /** Provoca una historia en un proyecto. */
  play(projectId: string, scenario: Scenario): void {
    if (this.#looks.get(projectId) !== 'sim') return;
    // Una historia nueva empieza de cero: lo que quedase a medias ya no se va a cerrar.
    this.#open.delete(projectId);
    for (const listener of this.#listeners) listener(projectId, null);
    this.#simulator?.play(projectId, scenario, this.#clock);
    this.#pump();
  }

  #pump(): void {
    for (const { event } of this.#simulator?.advance(this.#clock) ?? []) {
      this.#tell(toSignal(event), event.occurredAt);
    }
  }

  #tell(signal: OfficeSignal, at: number, told: Told = {}): void {
    const { projectId, category, outcome } = signal;
    const log = this.#log.get(projectId) ?? [];
    // Al entrar llegan varios de golpe, y no siempre en orden.
    const entry: Entry = { category, outcome, at, ...told };
    const next = [entry, ...log].sort((a, b) => b.at - a.at);
    // Cada cual con su sitio: muchos trabajos seguidos no se llevan el aviso de su workflow.
    const left = { jobs: KEEP, rest: KEEP };
    const kept = next.filter((e) => left[e.job ? 'jobs' : 'rest']-- > 0);
    this.#log.set(projectId, kept);
    const open = this.#open.get(projectId) ?? new Map<string, SignalCategory>();
    const name = told.workflow;
    // Cómo está el proyecto lo dice el workflow entero: que un trabajo falle puede estar previsto.
    if (told.job) return this.#say(signal);
    if (outcome === 'fail') open.set(name ?? category, category);
    // Con nombre, solo lo arregla el mismo workflow; que otro vaya bien no dice nada de este.
    else if (outcome === 'ok' && name) open.delete(name);
    // Un build en verde arregla los tests rotos; una alerta solo la cierra su resolución.
    else if (outcome === 'ok') {
      for (const [key, c] of [...open])
        if ((c === 'security') === (category === 'security')) open.delete(key);
    }
    this.#open.set(projectId, open);
    this.#say(signal);
  }

  #say(signal: OfficeSignal): void {
    for (const listener of this.#listeners) listener(signal.projectId, signal);
  }

  log(projectId: string): readonly Entry[] {
    return this.#log.get(projectId) ?? [];
  }

  /** `null`: es el directo y de ese proyecto aún no ha llegado nada. No se inventa un "en verde". */
  health(projectId: string): Health | null {
    if (this.live(projectId) && !this.log(projectId).length) return null;
    if (this.#open.get(projectId)?.size) return 'fail';
    const last = this.log(projectId).find((e) => !e.job);
    return last?.outcome === 'running' ? 'running' : 'ok';
  }

  /** Avisa de cada señal. Devuelve cómo dejar de escuchar. */
  listen(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => void this.#listeners.delete(listener);
  }
}
