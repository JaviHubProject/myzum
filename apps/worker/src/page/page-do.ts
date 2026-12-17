import { DurableObject } from 'cloudflare:workers';
import type { PageConfig, PublicPage } from '@myzum/shared';
import type { Env } from '../app.ts';
import { parseConfigInput, validateConfig } from './config-input.ts';
import type { ConfigInputError, ConfigIssue } from './config-input.ts';
import { projectPublicPage } from './public-page.ts';

export type PutConfigResult =
  | { ok: true; schemaVersion: number; revision: number }
  | { ok: false; error: ConfigInputError; issues?: ConfigIssue[] };

/**
 * Una página Myzum (ADR 0001). Solo conoce su propio almacenamiento: ningún método recibe
 * un pageId. Desde fuera solo se llega a ella con `pageStub()` (page-stub.ts).
 */
export class PageDO extends DurableObject<Env> {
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

  /** Valida y guarda la config (texto JSON). Cada escritura sube la revisión. */
  putConfig(raw: string): Promise<PutConfigResult> {
    const input = parseConfigInput(raw);
    if (!input.ok) return Promise.resolve(input);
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

  /** Vista pública de la página (solo lectura). null si no hay nada publicable. */
  getPublicPage(): Promise<PublicPage | null> {
    const config = this.readConfig();
    if (!config) return Promise.resolve(null);
    const page = projectPublicPage(config);
    if (!page) console.error('public_projection_invalid', {});
    return Promise.resolve(page);
  }

  /** Solo SELECT: si la tabla aún no existe, no la crea. */
  private readConfig(): PageConfig | null {
    const hasTable = this.ctx.storage.sql
      .exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'config'")
      .toArray();
    if (hasTable.length === 0) return null;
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
