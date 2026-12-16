import { DurableObject } from 'cloudflare:workers';
import type { PageConfig } from '@myzum/shared';
import type { Env } from '../app.ts';
import { parseConfigInput, validateConfig } from './config-input.ts';
import type { ConfigInputError, ConfigIssue } from './config-input.ts';

export type PutConfigResult =
  | { ok: true; schemaVersion: number; revision: number }
  | { ok: false; error: ConfigInputError; issues?: ConfigIssue[] };

/**
 * Una página Myzum (ADR 0001). Solo conoce su propio almacenamiento: ningún método recibe
 * un pageId. Desde fuera solo se llega a ella con `pageStub()` (page-stub.ts).
 */
export class PageDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      this.migrateStorage();
    });
  }

  /** Esquema interno del SQLite del DO. Solo crece con nuevas sentencias idempotentes. */
  private migrateStorage(): void {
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

  /** Valida y guarda la config (texto JSON). Cada escritura sube la revisión. */
  putConfig(raw: string): Promise<PutConfigResult> {
    const input = parseConfigInput(raw);
    if (!input.ok) return Promise.resolve(input);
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
    return Promise.resolve({
      ok: true,
      schemaVersion: input.config.version,
      revision: row.revision,
    });
  }

  /** Lee la config, la migra y la revalida. null si no hay o si lo guardado ya no vale. */
  getConfig(): Promise<PageConfig | null> {
    const rows = this.ctx.storage.sql
      .exec<{ json: string }>('SELECT json FROM config WHERE id = 1')
      .toArray();
    const stored = rows[0];
    if (!stored) return Promise.resolve(null);
    let value: unknown;
    try {
      value = JSON.parse(stored.json);
    } catch {
      console.error('stored_config_invalid', { error: 'invalid_json' });
      return Promise.resolve(null);
    }
    const result = validateConfig(value);
    if (!result.ok) {
      // Solo el tipo de error: nunca la config ni las rutas (pueden llevar datos).
      console.error('stored_config_invalid', { error: result.error });
      return Promise.resolve(null);
    }
    return Promise.resolve(result.config);
  }
}
