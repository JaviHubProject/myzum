import { storedEvent } from '@myzum/shared';
import type {
  FullVisitorEvent,
  PageConfig,
  RepoFacts,
  RepoSignal,
  SafeVisitorEvent,
  Snapshot,
  StoredEvent,
} from '@myzum/shared';
import { eventFor, scrub, sourceOf, toFull, toSafe } from './project-event.ts';

/** Eventos que se recuerdan por proyecto, y durante cuánto. */
export const MAX_EVENTS = 30;
export const KEEP_MS = 30 * 24 * 60 * 60 * 1000;
/** Un build que lleva tanto "en marcha" es que su final se perdió por el camino. */
export const STUCK_MS = 6 * 60 * 60 * 1000;
/** Lo que se retrasa el modo seguro, al azar entre estos dos (T10). */
export const SAFE_MIN_MS = 60_000;
export const SAFE_MAX_MS = 300_000;

const storedList = storedEvent.array().max(MAX_EVENTS);

/**
 * El historial de una página, en su propio almacenamiento. Una fila por proyecto: guardar un evento
 * escribe una fila y enseñar la página lee, como mucho, una por proyecto.
 */
export class History {
  readonly #sql: SqlStorage;
  constructor(sql: SqlStorage) {
    this.#sql = sql;
  }

  /** Guarda el evento en cada proyecto que siga ese repo y devuelve lo que ve ahora el modo completo. */
  add(
    config: PageConfig,
    repo: RepoFacts,
    signal: RepoSignal,
    now: number,
    safeAt: number,
  ): FullVisitorEvent[] {
    if (signal.occurredAt < now - KEEP_MS) return [];
    return config.projects.flatMap((project) => {
      const source = sourceOf(project, repo);
      const event = source && eventFor(project, source, signal, now);
      if (!event) return [];
      const before = this.#read(project.id, now);
      // GitHub repite avisos: el mismo hecho cuenta una vez.
      if (before.some((s) => s.event.id === event.id)) return [];
      const entry: StoredEvent = { repo: { id: repo.id, private: repo.private }, safeAt, event };
      const next = [entry, ...before].sort((a, b) => b.event.occurredAt - a.event.occurredAt);
      this.#write(project.id, next.slice(0, MAX_EVENTS), now);
      // Uno que llega tarde se guarda, pero no se cuenta como si acabase de pasar.
      const late = before.some(
        (s) => s.event.kind === event.kind && s.event.occurredAt > event.occurredAt,
      );
      const full = late ? null : toFull(event, source);
      return full ? [full] : [];
    });
  }

  /** Cómo está cada proyecto: lo último de cada tipo, del más antiguo al más nuevo. */
  snapshot<M extends 'full' | 'safe'>(config: PageConfig, mode: M, now: number): Snapshot<M>;
  snapshot(config: PageConfig, mode: 'full' | 'safe', now: number): Snapshot<'full' | 'safe'> {
    const full: FullVisitorEvent[] = [];
    const safe: SafeVisitorEvent[] = [];
    for (const { entry, source } of this.#visible(config, now)) {
      if (mode === 'full') {
        const e = toFull(entry.event, source);
        if (e && !full.some((x) => x.projectId === e.projectId && x.kind === e.kind)) full.push(e);
      } else if (entry.safeAt <= now) {
        const e = toSafe(entry.event);
        if (e && !safe.some((x) => x.projectId === e.projectId && x.action === e.action)) {
          safe.push(e);
        }
      }
    }
    return mode === 'full' ? { mode, events: full.reverse() } : { mode, events: safe.reverse() };
  }

  /**
   * Tras guardar la config: olvida los proyectos que ya no se publican y borra de lo guardado los
   * datos que el dueño ha dejado de enseñar.
   */
  tidy(config: PageConfig, now: number): void {
    if (!this.#exists()) return;
    const projects = new Map(config.projects.map((p) => [p.id, p]));
    for (const { project_id: id } of this.#sql
      .exec<{ project_id: string }>('SELECT project_id FROM history')
      .toArray()) {
      const project = projects.get(id);
      const kept = this.#read(id, now).flatMap((entry) => {
        const source = project && sourceOf(project, entry.repo);
        const event = source && scrub(entry.event, source);
        return event ? [{ ...entry, event }] : [];
      });
      this.#write(id, kept, now);
    }
  }

  *#visible(config: PageConfig, now: number) {
    if (!this.#exists()) return;
    for (const project of config.projects) {
      for (const entry of this.#read(project.id, now)) {
        const source = sourceOf(project, entry.repo);
        const stuck =
          (entry.event.status === 'queued' || entry.event.status === 'in_progress') &&
          entry.event.occurredAt < now - STUCK_MS;
        if (source && !stuck) yield { entry, source };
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
    if (!row) return [];
    const list = storedList.safeParse(JSON.parse(row.json));
    // De una versión anterior o estropeado: se empieza de cero, que es solo historial.
    return list.success ? list.data.filter((s) => s.event.occurredAt >= now - KEEP_MS) : [];
  }

  #write(projectId: string, list: readonly StoredEvent[], now: number): void {
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS history (
        project_id TEXT PRIMARY KEY,
        json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      ) STRICT, WITHOUT ROWID
    `);
    if (list.length) {
      this.#sql.exec(
        `INSERT INTO history (project_id, json, updated_at) VALUES (?, ?, ?)
         ON CONFLICT (project_id) DO UPDATE SET
           json = excluded.json, updated_at = excluded.updated_at`,
        projectId,
        JSON.stringify(list),
        now,
      );
    } else this.#sql.exec('DELETE FROM history WHERE project_id = ?', projectId);
    // Un proyecto que lleva un mes callado tampoco conserva lo suyo.
    this.#sql.exec('DELETE FROM history WHERE updated_at < ?', now - KEEP_MS);
  }
}
