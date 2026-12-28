import { crewMember, CREW_QUIET_MS } from '@myzum/shared';
import type { CrewBeat, CrewMember, PageConfig } from '@myzum/shared';
import { tellsReal } from './public-page.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Avisos al día de una página: cada uno escribe una vez, y la cuota gratuita es de todas (ADR 0037). */
export const DAILY_BEATS = 4000;
const KEY = 'crew';

/** Quién hace qué ahora mismo. `run` no sale nunca de aquí. */
interface Kept {
  day: number;
  count: number;
  now: (CrewMember & { run: string })[];
}

/**
 * El equipo de agentes de una página (ADR 0045). No hay historial: solo lo último de cada uno, en un
 * único valor, para que un aviso cueste una sola escritura.
 */
export class Crew {
  readonly #kv: SyncKvStorage;
  constructor(kv: SyncKvStorage) {
    this.#kv = kv;
  }

  #read(now: number): Kept {
    const day = Math.floor(now / DAY_MS);
    const kept = this.#kv.get<Kept>(KEY);
    return {
      day,
      count: kept?.day === day ? kept.count : 0,
      now: (kept?.now ?? []).filter((m) => m.at > now - CREW_QUIET_MS),
    };
  }

  /** `null` si nadie de ese edificio tiene ese puesto; `false` si hoy ya no caben más avisos. */
  hear(
    config: PageConfig,
    projectId: string,
    beat: CrewBeat,
    now: number,
  ): CrewMember | false | null {
    const project = config.projects.find((p) => p.id === projectId);
    const posts = (project?.agents ?? []).filter((a) => a.crew === beat.post);
    if (!project || !tellsReal(project) || !posts.length) return null;
    const kept = this.#read(now);
    if (kept.count >= DAILY_BEATS) return false;
    const busy = (agent: string) =>
      kept.now.find((m) => m.projectId === projectId && m.agent === agent);
    // Quien ya llevaba ese encargo; si es nuevo, alguien libre; y si no hay, el que lleve más callado.
    const who =
      posts.find((a) => busy(a.id)?.run === beat.run) ??
      posts.find((a) => (busy(a.id)?.state ?? 'done') === 'done') ??
      [...posts].sort((a, b) => (busy(a.id)?.at ?? 0) - (busy(b.id)?.at ?? 0))[0];
    if (!who) return null;
    const { doing, state } = beat;
    // El título solo llega al empezar: dura lo que dure ese encargo.
    const was = busy(who.id);
    const title = beat.title ?? (was?.run === beat.run ? was.title : undefined);
    const member = { projectId, agent: who.id, doing, state, at: now, ...(title && { title }) };
    const others = kept.now.filter((m) => m.projectId !== projectId || m.agent !== who.id);
    this.#kv.put(KEY, {
      day: kept.day,
      count: kept.count + 1,
      now: [...others, { ...member, run: beat.run }],
    } satisfies Kept);
    return member;
  }

  /** Borra lo caducado. Devuelve cuándo caduca lo siguiente, o `null` si no queda nada. */
  purge(now: number): number | null {
    if (!this.#kv.get<Kept>(KEY)?.now.length) return null;
    const kept = this.#read(now);
    this.#kv.put(KEY, kept);
    return kept.now.length ? Math.min(...kept.now.map((m) => m.at)) + CREW_QUIET_MS : null;
  }

  /** Tras guardar: lo de edificios que ya no enseñan lo real, o de personajes que ya no son de nadie. */
  tidy(config: PageConfig): void {
    const kept = this.#kv.get<Kept>(KEY);
    if (!kept?.now.length) return;
    const now = kept.now.filter((m) => {
      const project = config.projects.find((p) => p.id === m.projectId);
      return (
        project && tellsReal(project) && project.agents?.some((a) => a.id === m.agent && a.crew)
      );
    });
    if (now.length !== kept.now.length) this.#kv.put(KEY, { ...kept, now });
  }

  forget(projectId: string): void {
    const kept = this.#kv.get<Kept>(KEY);
    if (!kept) return;
    this.#kv.put(KEY, { ...kept, now: kept.now.filter((m) => m.projectId !== projectId) });
  }

  /** Lo que ve quien llega: solo de edificios que se publican y de personajes que siguen ahí. */
  seen(config: PageConfig, now: number): CrewMember[] {
    return this.#read(now).now.flatMap((kept) => {
      // Campo a campo y con su esquema: lo que se guarde de más no sale (ADR 0002).
      const { projectId, agent, doing, state, at, title } = kept;
      const m = crewMember.parse({ projectId, agent, doing, state, at, ...(title && { title }) });
      const project = config.projects.find((p) => p.id === m.projectId);
      const still =
        project && tellsReal(project) && project.agents?.some((a) => a.id === m.agent && a.crew);
      return still ? [m] : [];
    });
  }
}
