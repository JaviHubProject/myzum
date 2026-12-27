import { DurableObject } from 'cloudflare:workers';
import type { PageConfig, PublicPage, RepoFacts, RepoSignal } from '@myzum/shared';
import type { Env } from '../app.ts';
import { parseConfigInput, validateConfig } from './config-input.ts';
import type { ConfigInputError, ConfigIssue } from './config-input.ts';
import { History, SAFE_MIN_MS, SAFE_SPREAD } from './history.ts';
import { sourceOf } from './project-event.ts';
import { projectPublicPage } from './public-page.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Avisos al día que se guardan por página. */
export const MAX_EVENTS_PER_DAY = 600;
const METER = 'events-today';

export type PutConfigResult =
  | { ok: true; schemaVersion: number; revision: number }
  | { ok: false; error: ConfigInputError | 'stale' | 'erased'; issues?: ConfigIssue[] };

/**
 * Una página Myzum (ADR 0001). Solo conoce su propio almacenamiento: ningún método recibe
 * un pageId. Desde fuera solo se llega a ella con `pageStub()` (page-stub.ts).
 */
export class PageDO extends DurableObject<Env> {
  readonly #history = new History(this.ctx.storage.sql);

  /**
   * El esquema se crea en la primera escritura, no al arrancar: una visita a una página
   * sin config no escribe nada (cero escrituras por visita, ADR 0015). Las migraciones
   * futuras de una tabla ya existente irán aquí, dentro de `blockConcurrencyWhile`.
   */
  private ensureSchema(): void {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS config (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        schema_version INTEGER NOT NULL,
        revision INTEGER NOT NULL CHECK (revision >= 1),
        json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      ) STRICT
    `);
  }

  /**
   * Valida y guarda la config (texto JSON). Cada escritura sube la revisión. Con `expected`,
   * solo si nadie ha guardado desde esa revisión (0: aún no había nada).
   */
  putConfig(raw: string, expected?: number): Promise<PutConfigResult> {
    const input = parseConfigInput(raw);
    if (!input.ok) return Promise.resolve(input);
    if (this.hasTable('erased')) return Promise.resolve({ ok: false, error: 'erased' });
    // Sin esperas hasta escribir: el DO atiende de una en una y nadie se cuela en medio.
    if (expected !== undefined && this.readRevision() !== expected) {
      return Promise.resolve({ ok: false, error: 'stale' });
    }
    this.ensureSchema();
    const row = this.ctx.storage.sql
      .exec<{ revision: number }>(
        `INSERT INTO config (id, schema_version, revision, json, updated_at)
         VALUES (1, ?, 1, ?, ?)
         ON CONFLICT (id) DO UPDATE SET
           schema_version = excluded.schema_version,
           revision = config.revision + 1,
           json = excluded.json,
           updated_at = excluded.updated_at
         RETURNING revision`,
        input.config.version,
        JSON.stringify(input.config),
        Date.now(),
      )
      .one();
    this.#history.tidy(input.config, Date.now());
    return Promise.resolve({
      ok: true,
      schemaVersion: input.config.version,
      revision: row.revision,
    });
  }

  /** Lee la config, la migra y la revalida. null si no hay o si lo guardado ya no vale. */
  getConfig(): Promise<PageConfig | null> {
    return Promise.resolve(this.readConfig());
  }

  /** Lo que edita su dueño: la config entera y la revisión sobre la que trabaja. */
  getForOwner(): Promise<{ revision: number; config: PageConfig | null }> {
    return Promise.resolve({ revision: this.readRevision(), config: this.readConfig() });
  }

  /**
   * Borra todo lo que guarda la página, sin vuelta atrás. Queda una tabla vacía como marca: un
   * guardado que ya estuviera en camino no puede devolverle la vida.
   */
  async erase(): Promise<void> {
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS erased (id INTEGER PRIMARY KEY) STRICT');
  }

  /** Vista pública de la página (solo lectura). null si no hay nada publicable. */
  getPublicPage(): Promise<PublicPage | null> {
    const config = this.readConfig();
    if (!config) return Promise.resolve(null);
    const page = projectPublicPage(config);
    if (!page) console.error('public_projection_invalid', {});
    return Promise.resolve(page);
  }

  /**
   * Algo ha pasado en un repo de la persona dueña de esta página (ADR 0034). Lo guarda en los
   * proyectos que lo siguen; si no hay ninguno, no queda nada. Sin `signal`, solo cuenta si el repo
   * es privado.
   */
  async ingest(repo: RepoFacts, signal: RepoSignal | null): Promise<void> {
    const alarm = await this.ctx.storage.getAlarm();
    const now = Date.now();
    const config = this.readConfig();
    if (config && this.#history.relabel(repo, now)) this.#history.tidy(config, now);
    if (!config || !signal || !config.projects.some((p) => sourceOf(p, repo))) return;
    if (!this.withinDay(now)) return;
    this.#history.add(config, repo, signal, now, now + safeDelay());
    if (alarm === null) await this.ctx.storage.setAlarm(now + DAY_MS);
  }

  forgetRepos(ids: readonly number[]): Promise<void> {
    this.#history.forget(ids, Date.now());
    return Promise.resolve();
  }

  /** Una vez al día, mientras quede algo: lo de hace más de un mes se borra de verdad. */
  override async alarm(): Promise<void> {
    const now = Date.now();
    if (this.#history.purge(now)) await this.ctx.storage.setAlarm(now + DAY_MS);
  }

  /** Un repo muy ruidoso no puede gastar la cuota de escritura de todas las páginas. */
  private withinDay(now: number): boolean {
    const day = Math.floor(now / DAY_MS);
    const before = this.ctx.storage.kv.get<{ day: number; count: number }>(METER);
    const count = before?.day === day ? before.count + 1 : 1;
    if (count > MAX_EVENTS_PER_DAY) return false;
    this.ctx.storage.kv.put(METER, { day, count });
    return true;
  }

  /** Solo SELECT: preguntar no crea la tabla. */
  private hasTable(name: 'config' | 'erased'): boolean {
    return (
      this.ctx.storage.sql
        .exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", name)
        .toArray().length > 0
    );
  }

  private readRevision(): number {
    if (!this.hasTable('config')) return 0;
    const [row] = this.ctx.storage.sql
      .exec<{ revision: number }>('SELECT revision FROM config WHERE id = 1')
      .toArray();
    return row?.revision ?? 0;
  }

  private readConfig(): PageConfig | null {
    if (!this.hasTable('config')) return null;
    const rows = this.ctx.storage.sql
      .exec<{ json: string }>('SELECT json FROM config WHERE id = 1')
      .toArray();
    const stored = rows[0];
    if (!stored) return null;
    let value: unknown;
    try {
      value = JSON.parse(stored.json);
    } catch {
      console.error('stored_config_invalid', { error: 'invalid_json' });
      return null;
    }
    const result = validateConfig(value);
    if (!result.ok) {
      // Solo el tipo de error: nunca la config ni las rutas (pueden llevar datos).
      console.error('stored_config_invalid', { error: result.error });
      return null;
    }
    return result.config;
  }
}

/** Al azar, para que la hora a la que se ve algo en modo seguro no diga cuándo pasó (T10). */
function safeDelay(): number {
  const [n = 0] = crypto.getRandomValues(new Uint32Array(1));
  // Con una máscara de bits, todos los valores salen igual de a menudo.
  return SAFE_MIN_MS + (n & SAFE_SPREAD);
}
