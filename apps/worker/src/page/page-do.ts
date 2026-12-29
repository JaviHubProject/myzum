import { DurableObject } from 'cloudflare:workers';
import { CREW_QUIET_MS } from '@myzum/shared';
import type {
  CrewBeat,
  CvSheet,
  Invite,
  LiveState,
  NewInvite,
  PageConfig,
  PublicPage,
  RepoFacts,
  RepoSignal,
} from '@myzum/shared';
import type { Env } from '../app.ts';
import { parseConfigInput, validateConfig } from './config-input.ts';
import type { ConfigInputError, ConfigIssue } from './config-input.ts';
import { Crew } from './crew.ts';
import { CvStore } from './cv-store.ts';
import { History, SAFE_MAX_MS, SAFE_MIN_MS, SAFE_SPREAD } from './history.ts';
import { Invites } from './invites.ts';
import { Live, refuseMessage } from './live.ts';
import { sourceOf } from './project-event.ts';
import { projectPublicPage } from './public-page.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * Lo que puede escribir una página al día (ADR 0037). La cuota gratuita de escritura es de todas.
 */
export const DAILY = {
  events: 200,
  jobs: 400,
  strangers: 40,
  saves: 200,
  cv: 20,
  invites: 100,
} as const;
type Metered = keyof typeof DAILY;
/** Marca de que quien opera la instancia ha retirado la página. */
const RETIRED = 'retired';

/** Hasta cuándo se ha contado todo al modo seguro. */
const SAFE_SENT = 'safe-sent';
/** Interna, entre el Worker y su Durable Object: el SHA-256 del código. */
export const HASH_HEADER = 'X-Myzum-Code-Hash';

export type PutConfigResult =
  | { ok: true; schemaVersion: number; revision: number }
  | { ok: false; error: ConfigInputError | 'stale' | 'erased' | 'full'; issues?: ConfigIssue[] };

/**
 * Una página Myzum (ADR 0001). Solo conoce su propio almacenamiento: ningún método recibe
 * un pageId. Desde fuera solo se llega a ella con `pageStub()` (page-stub.ts).
 */
export class PageDO extends DurableObject<Env> {
  readonly #history = new History(this.ctx.storage.sql);
  readonly #cv = new CvStore(this.ctx.storage.sql);
  readonly #invites = new Invites(this.ctx.storage.sql);
  readonly #live = new Live(this.ctx);
  readonly #crew = new Crew(this.ctx.storage.kv);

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
    if (!this.withinDay('saves')) return Promise.resolve({ ok: false, error: 'full' });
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
    this.#crew.tidy(input.config);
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

  /**
   * Lo que edita su dueño: la config entera y la revisión sobre la que trabaja. `full`: hoy ya no puede
   * guardar más.
   */
  getForOwner(): Promise<{
    revision: number;
    config: PageConfig | null;
    cvPages: number;
    full: boolean;
  }> {
    return Promise.resolve({
      full: this.today('saves') >= DAILY.saves,
      revision: this.readRevision(),
      config: this.readConfig(),
      cvPages: this.#cv.pages,
    });
  }

  /** Cambia el CV (ADR 0036). Falso si aún no hay página o si hoy ya se ha cambiado demasiado. */
  setCv(sheets: readonly { sheet: CvSheet; jpeg: ArrayBuffer }[]): Promise<boolean> {
    if (!this.readConfig() || !this.withinDay('cv')) return Promise.resolve(false);
    // Todo o nada: si una hoja no entra, se queda el CV que había.
    this.ctx.storage.transactionSync(() => this.#cv.set(sheets));
    return Promise.resolve(true);
  }

  /** Quitarlo no tiene tope: dejar de enseñar algo tiene que poder hacerse siempre. */
  clearCv(): Promise<void> {
    this.ctx.storage.transactionSync(() => this.#cv.clear());
    return Promise.resolve();
  }

  /** Una hoja del CV, o el PDF entero. Sin página publicada no hay CV. */
  getCv(what: number | 'pdf'): Promise<ArrayBuffer | null> {
    if (!this.readConfig()) return Promise.resolve(null);
    return Promise.resolve(
      what === 'pdf' ? (this.#cv.pdf()?.buffer ?? null) : this.#cv.image(what),
    );
  }

  /**
   * Borra todo lo que guarda la página, sin vuelta atrás. Queda una tabla vacía como marca: un
   * guardado que ya estuviera en camino no puede devolverle la vida.
   */
  async erase(): Promise<void> {
    this.#live.close();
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
    const { pages } = this.#cv;
    if (page && pages) page.page.cvFile = { pages };
    return Promise.resolve(page);
  }

  /**
   * Algo ha pasado en un repo de la persona dueña de esta página (ADR 0034). Lo guarda en los
   * proyectos que lo siguen; si no hay ninguno, no queda nada. Sin `signal`, solo cuenta si el repo
   * es privado. `own`: lo ha provocado alguien con permiso en el repo; lo de los demás tiene un tope
   * aparte, para que un desconocido no pueda dejar mudo el directo.
   */
  async ingest(repo: RepoFacts, signal: RepoSignal | null, own = true): Promise<void> {
    const alarm = await this.ctx.storage.getAlarm();
    const now = Date.now();
    const config = this.readConfig();
    if (config && this.#history.relabel(repo, now)) this.#history.tidy(config, now);
    if (this.retired()) return;
    if (!config || !signal || !config.projects.some((p) => sourceOf(p, repo))) return;
    if (signal.kind === 'ci.job') {
      // Al modo seguro no le llega nada, así que no hay entrega que preparar.
      if (!this.#history.knows(config, repo, signal, now) || !this.withinDay('jobs')) return;
      return this.#live.tell(this.#history.add(config, repo, signal, now, now), now);
    }
    if (!this.withinDay(own ? 'events' : 'strangers')) return;
    // El modo seguro se entera a la vez de todo lo que haya pasado mientras tanto (T10).
    const together = alarm !== null && alarm >= now + SAFE_MIN_MS && alarm <= now + SAFE_MAX_MS;
    const safeAt = together ? alarm : now + safeDelay();
    this.#live.tell(this.#history.add(config, repo, signal, now, safeAt), now);
    if (alarm === null || alarm > safeAt) await this.ctx.storage.setAlarm(safeAt);
  }

  /** Un agente del equipo de su dueño cuenta qué hace (ADR 0045). Falso si nadie tiene ese puesto. */
  async hearCrew(projectId: string, beat: CrewBeat): Promise<boolean> {
    const config = this.readConfig();
    if (!config || this.retired()) return false;
    const now = Date.now();
    const member = this.#crew.hear(config, projectId, beat, now);
    if (!member) return member !== null;
    this.#live.tellCrew([member], now);
    // Diez minutos son diez minutos: si ya no llega nada más, hay que borrarlo (ADR 0045).
    const gone = now + CREW_QUIET_MS;
    const alarm = await this.ctx.storage.getAlarm();
    if (alarm === null) await this.ctx.storage.setAlarm(gone);
    return true;
  }

  /** Se ha anulado una llave de ese edificio: lo que contó se va con ella. */
  forgetCrew(projectId: string): Promise<void> {
    this.#crew.forget(projectId);
    return Promise.resolve();
  }

  forgetRepos(ids: readonly number[]): Promise<void> {
    this.#history.forget(ids, Date.now());
    return Promise.resolve();
  }

  /**
   * Le toca al modo seguro: cómo ha quedado cada cosa desde la última vez. Y una vez al día, mientras
   * quede algo, lo de hace más de un mes se borra de verdad.
   */
  override async alarm(): Promise<void> {
    const now = Date.now();
    this.#live.expire(now);
    this.#invites.purge(now);
    const crewUntil = this.#crew.purge(now);
    const config = this.readConfig();
    if (config) {
      const since = this.ctx.storage.kv.get<number>(SAFE_SENT) ?? 0;
      this.#live.tell(this.#history.snapshot(config, 'safe', now, since).events, now);
      this.ctx.storage.kv.put(SAFE_SENT, now);
    }
    const next = this.#history.purge(now) ? (this.#history.nextSafe(now) ?? now + DAY_MS) : null;
    const soonest = Math.min(next ?? Infinity, crewUntil ?? Infinity);
    if (soonest !== Infinity) await this.ctx.storage.setAlarm(soonest);
  }

  /** Crea un código. Aquí solo llega su SHA-256 (ADR 0004). `null` si ya hay demasiados. */
  createInvite(input: NewInvite, hash: string): Promise<Invite | null> {
    if (!this.readConfig() || !this.withinDay('invites')) return Promise.resolve(null);
    return Promise.resolve(this.#invites.create(input, hash, Date.now()));
  }

  listInvites(): Promise<Invite[]> {
    return Promise.resolve(this.#invites.list(Date.now()));
  }

  /** Anula un código y corta en el momento a quien estuviera mirando con él. */
  removeInvite(id: string): Promise<boolean> {
    const removed = this.#invites.remove(id);
    if (removed) this.#live.close(id);
    return Promise.resolve(removed);
  }

  /** La retira o la devuelve (ADR 0037). Retirada, corta a todo el que mire y no abre a nadie más. */
  setRetired(retired: boolean): Promise<void> {
    if (retired) this.ctx.storage.kv.put(RETIRED, true);
    else this.ctx.storage.kv.delete(RETIRED);
    if (retired) this.#live.close();
    return Promise.resolve();
  }
  private retired(): boolean {
    return this.ctx.storage.kv.get<boolean>(RETIRED) === true;
  }

  /** Lo que ve quien trae ese código. Sin página publicada, lo mismo que si no existiera. */
  getLive(hash: string): Promise<LiveState | 'no_page' | 'no_code'> {
    const now = Date.now();
    const config = this.readConfig();
    if (!config || this.retired()) return Promise.resolve('no_page');
    const invite = this.#invites.find(hash, now);
    if (!invite) return Promise.resolve('no_code');
    return Promise.resolve({
      until: invite.expiresAt,
      now: this.#history.snapshot(config, invite.mode, now),
      ...(invite.mode === 'full' && { crew: this.#crew.seen(config, now) }),
    });
  }

  /** Solo abre el directo. La dirección no llega de fuera: la pone `openLive` (page-stub.ts). */
  override async fetch(request: Request): Promise<Response> {
    const now = Date.now();
    const config = this.readConfig();
    if (!config || this.retired()) return new Response(null, { status: 404 });
    const invite = this.#invites.find(request.headers.get(HASH_HEADER) ?? '', now);
    if (!invite) return new Response(null, { status: 403 });
    const { events } = this.#history.snapshot(config, invite.mode, now);
    const crew = invite.mode === 'full' ? this.#crew.seen(config, now) : [];
    return this.#live.open(invite, events, crew, now) ?? new Response(null, { status: 429 });
  }

  override webSocketMessage(ws: WebSocket): void {
    refuseMessage(ws);
  }

  private today(what: Metered): number {
    const kept = this.ctx.storage.kv.get<{ day: number; count: number }>(`${what}-today`);
    return kept?.day === Math.floor(Date.now() / DAY_MS) ? kept.count : 0;
  }
  /** Una sola página no puede gastar la cuota de escritura de todas. */
  private withinDay(what: Metered): boolean {
    const count = this.today(what) + 1;
    if (count > DAILY[what]) return false;
    this.ctx.storage.kv.put(`${what}-today`, { day: Math.floor(Date.now() / DAY_MS), count });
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
