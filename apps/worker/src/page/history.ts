import { GENERIC_ACTIONS, RECENT_EVENTS, RECENT_JOBS, storedEvent } from '@myzum/shared';
import type {
  FullVisitorEvent,
  PageConfig,
  RepoFacts,
  RepoSignal,
  SafeVisitorEvent,
  Snapshot,
  StoredEvent,
} from '@myzum/shared';
import { eventFor, roundedHour, scrub, sourceOf, toFull, toSafe } from './project-event.ts';

/** Eventos que se recuerdan por proyecto, y durante cuánto. */
export const MAX_EVENTS = 30;
/** Trabajos de esos eventos. Van aparte: un workflow con cien no puede llevarse los demás avisos. */
export const MAX_JOBS = 40;
export const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
/** Proyectos que pueden seguir un mismo repo: cada uno cuesta una escritura por evento. */
export const MAX_FOLLOWERS = 5;
/** Un build que lleva tanto "en marcha" es que su final se perdió por el camino. */
export const STUCK_MS = 6 * 60 * 60 * 1000;
/** Lo que se retrasa el modo seguro: al azar, entre 1 minuto y algo más de 5 (T10). */
export const SAFE_MIN_MS = 60_000;
/** 18 bits a uno: hasta 262 segundos más. */
export const SAFE_SPREAD = 0x3ffff;
export const SAFE_MAX_MS = SAFE_MIN_MS + SAFE_SPREAD;

/** Más lo último de cada acción que ya ve el modo seguro, que no se tira por falta de sitio. */
const storedList = storedEvent.array().max(MAX_EVENTS + MAX_JOBS + GENERIC_ACTIONS.length);

/**
 * El historial de una página, en su propio almacenamiento. Una fila por proyecto: guardar un evento
 * escribe una fila y enseñar la página lee, como mucho, una por proyecto.
 */
export class History {
  readonly #sql: SqlStorage;
  constructor(sql: SqlStorage) {
    this.#sql = sql;
  }

  /**
   * Guarda el evento en los proyectos que siguen ese repo y devuelve lo que ve ahora el modo
   * completo.
   */
  add(
    config: PageConfig,
    repo: RepoFacts,
    signal: RepoSignal,
    now: number,
    safeAt: number,
  ): FullVisitorEvent[] {
    if (signal.occurredAt < now - KEEP_MS) return [];
    const following = config.projects.flatMap((project) => {
      const source = sourceOf(project, repo);
      return source ? [{ project, source }] : [];
    });
    return following.slice(0, MAX_FOLLOWERS).flatMap(({ project, source }) => {
      const before = this.#read(project.id, now);
      const known = signal.kind === 'ci.job' ? withRun(signal, before) : signal;
      const event = known && eventFor(project, source, known, now);
      if (!event) return [];
      // GitHub repite avisos: el mismo hecho cuenta una vez.
      if (before.some((s) => s.event.id === event.id)) return [];
      const entry: StoredEvent = { repo: { id: repo.id, private: repo.private }, safeAt, event };
      const next = [entry, ...before].sort((a, b) => b.event.occurredAt - a.event.occurredAt);
      this.#write(project.id, trim(next, now));
      // Uno que llega tarde se guarda, pero no se cuenta como si acabase de pasar.
      const late = before.some(
        (s) => sameStep(s.event, event) && s.event.occurredAt > event.occurredAt,
      );
      const full = late ? null : toFull(event, source);
      return full ? [full] : [];
    });
  }

  /** Ese trabajo se puede contar: si no, ni se gasta una escritura en él. */
  knows(config: PageConfig, repo: RepoFacts, job: RepoSignal, now: number): boolean {
    return config.projects.some((p) => {
      const source = sourceOf(p, repo);
      const known = source && withRun(job, this.#read(p.id, now));
      return !!known && eventFor(p, source, known, now) !== null;
    });
  }

  /** Lo que se ha guardado de un repo sigue su visibilidad de hoy, no la de aquel día (T16). */
  relabel(repo: Pick<RepoFacts, 'id' | 'private'>, now: number): boolean {
    return this.#rewrite(now, (entry) =>
      entry.repo.id === repo.id && entry.repo.private !== repo.private
        ? { ...entry, repo: { id: repo.id, private: repo.private } }
        : entry,
    );
  }

  /** Repos que ya no se pueden ver: se borra lo suyo. */
  forget(repos: readonly number[], now: number): void {
    this.#rewrite(now, (entry) => (repos.includes(entry.repo.id) ? null : entry));
  }

  /**
   * Cómo está cada proyecto: lo último de cada tipo, del más antiguo al más nuevo. `since`: en modo
   * seguro, solo lo que ha podido verse después de ese momento.
   */
  snapshot<M extends 'full' | 'safe'>(
    config: PageConfig,
    mode: M,
    now: number,
    since?: number,
  ): Snapshot<M>;
  snapshot(
    config: PageConfig,
    mode: 'full' | 'safe',
    now: number,
    since = 0,
  ): Snapshot<'full' | 'safe'> {
    const full: FullVisitorEvent[] = [];
    const safe: { event: SafeVisitorEvent; safeAt: number }[] = [];
    for (const { entry, source } of this.#visible(config, mode, now)) {
      if (mode === 'full') {
        const e = toFull(entry.event, source);
        const mine = full.filter((x) => x.projectId === e?.projectId);
        // Lo último de cada tipo y, además, cómo han ido los pasos de los últimos cambios.
        const fresh = !mine.some((x) => x.kind === e?.kind);
        const job = e?.kind === 'ci.job';
        const alike = mine.filter((x) => (x.kind === 'ci.job') === job).length;
        const room = alike < (job ? RECENT_JOBS : RECENT_EVENTS);
        const step = room && !mine.some((x) => e && sameStep(x, e));
        if (e && (fresh || step)) full.push(e);
      } else if (entry.safeAt <= now) {
        const event = toSafe(entry.event);
        const known = safe.some(
          (x) => x.event.projectId === event?.projectId && x.event.action === event.action,
        );
        if (event && !known) safe.push({ event, safeAt: entry.safeAt });
      }
    }
    if (mode === 'full') return { mode, events: full.reverse() };
    const events = safe.filter((s) => s.safeAt > since).map((s) => s.event);
    return { mode, events: events.reverse() };
  }

  /**
   * Tras guardar la config: olvida los proyectos que ya no se publican y borra de lo guardado los
   * datos que el dueño ha dejado de enseñar.
   */
  tidy(config: PageConfig, now: number): void {
    const projects = new Map(config.projects.map((p) => [p.id, p]));
    this.#rewrite(now, (entry, projectId) => {
      const project = projects.get(projectId);
      const source = project && sourceOf(project, entry.repo);
      const event = source && scrub(entry.event, source);
      return event ? { ...entry, event } : null;
    });
  }

  /** Lo próximo que le toca al modo seguro, o `null` si no espera nada. */
  nextSafe(now: number): number | null {
    const waiting = this.#rows()
      .flatMap((row) => parse(row.json))
      .map((entry) => entry.safeAt)
      .filter((at) => at > now);
    return waiting.length ? Math.min(...waiting) : null;
  }

  /** Tira lo de hace más de un mes. Devuelve si queda algo. */
  purge(now: number): boolean {
    this.#rewrite(now, (entry) => entry);
    return this.#rows().length > 0;
  }

  /** Repasa todo lo guardado y escribe solo las filas que cambian. Devuelve si ha cambiado algo. */
  #rewrite(
    now: number,
    change: (entry: StoredEvent, projectId: string) => StoredEvent | null,
  ): boolean {
    let changed = false;
    for (const { project_id: id, json } of this.#rows()) {
      const all = parse(json);
      const kept = recent(all, now).flatMap((entry) => change(entry, id) ?? []);
      if (JSON.stringify(kept) === JSON.stringify(all)) continue;
      this.#write(id, kept);
      changed = true;
    }
    return changed;
  }

  #rows(): { project_id: string; json: string }[] {
    if (!this.#exists()) return [];
    return this.#sql
      .exec<{ project_id: string; json: string }>('SELECT project_id, json FROM history')
      .toArray();
  }

  /**
   * Lo que puede salir, con el origen que lo permite. En modo seguro, cuándo deja de verse también se
   * calcula con la hora redondeada: si no, el momento en que desaparece diría la hora exacta (T10).
   */
  *#visible(config: PageConfig, mode: 'full' | 'safe', now: number) {
    if (!this.#exists()) return;
    for (const project of config.projects) {
      for (const entry of this.#read(project.id, now)) {
        const { status, occurredAt } = entry.event;
        const at = mode === 'safe' ? roundedHour(occurredAt) : occurredAt;
        const running = status === 'queued' || status === 'in_progress';
        const source = sourceOf(project, entry.repo);
        if (source && at >= now - (running ? STUCK_MS : KEEP_MS)) yield { entry, source };
      }
    }
  }

  #exists(): boolean {
    return (
      this.#sql
        .exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'history'")
        .toArray().length > 0
    );
  }

  #read(projectId: string, now: number): StoredEvent[] {
    if (!this.#exists()) return [];
    const [row] = this.#sql
      .exec<{ json: string }>('SELECT json FROM history WHERE project_id = ?', projectId)
      .toArray();
    return row ? recent(parse(row.json), now) : [];
  }

  #write(projectId: string, list: readonly StoredEvent[]): void {
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS history (
        project_id TEXT PRIMARY KEY,
        json TEXT NOT NULL
      ) STRICT, WITHOUT ROWID
    `);
    if (list.length) {
      this.#sql.exec(
        `INSERT INTO history (project_id, json) VALUES (?, ?)
         ON CONFLICT (project_id) DO UPDATE SET json = excluded.json`,
        projectId,
        JSON.stringify(list),
      );
    } else this.#sql.exec('DELETE FROM history WHERE project_id = ?', projectId);
  }
}

/** El mismo paso del mismo cambio: de sus avisos solo interesa el último. */
type StepOf = Pick<FullVisitorEvent, 'kind' | 'stage' | 'sha' | 'workflow' | 'job'>;
const sameStep = (a: StepOf, b: StepOf) =>
  a.kind === b.kind &&
  a.stage === b.stage &&
  a.sha === b.sha &&
  a.workflow === b.workflow &&
  a.job === b.job;

/**
 * Un trabajo con lo que se sabe de su ejecución, o `null` si no se conoce. El aviso de un trabajo no
 * dice si lo ha lanzado un desconocido desde una copia; el de su ejecución sí, y de esas no se guarda
 * el nombre del workflow (ADR 0049).
 */
function withRun(job: RepoSignal, before: readonly StoredEvent[]): RepoSignal | null {
  const run = before.find((s) => s.event.id.startsWith(`run-${String(job.run)}-`))?.event;
  if (!run?.workflow) return null;
  const { workflow, sha, ref } = run;
  return { ...job, workflow, ...(sha && { sha }), ...(ref && { ref }) };
}

/** De una versión anterior o estropeado: se empieza de cero, que es solo historial. */
function parse(json: string): StoredEvent[] {
  const list = storedList.safeParse(JSON.parse(json));
  return list.success ? list.data : [];
}
const recent = (list: readonly StoredEvent[], now: number) =>
  list.filter((s) => s.event.occurredAt >= now - KEEP_MS);

/**
 * Los últimos, y lo que el modo seguro está enseñando de cada acción: si desapareciera al llegar
 * otro, su hueco diría que acaba de pasar algo (T10).
 */
function trim(list: readonly StoredEvent[], now: number): StoredEvent[] {
  const shown = new Set<string>();
  const left = { jobs: MAX_JOBS, rest: MAX_EVENTS };
  return list.filter(({ event, safeAt }) => {
    if (event.kind === 'ci.job') return left.jobs-- > 0;
    const action = toSafe(event)?.action;
    const onShow = action !== undefined && safeAt <= now && !shown.has(action);
    if (onShow) shown.add(action);
    return left.rest-- > 0 || onShow;
  });
}
