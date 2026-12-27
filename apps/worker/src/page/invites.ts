import { MAX_INVITES } from '@myzum/shared';
import type { Invite, InviteMode, NewInvite } from '@myzum/shared';
import { newRandomId } from '../ids.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
type Row = { id: string; label: string; mode: InviteMode; created_at: number; expires_at: number };

const toInvite = (r: Row): Invite => ({
  id: r.id,
  label: r.label,
  mode: r.mode,
  createdAt: r.created_at,
  expiresAt: r.expires_at,
});

/**
 * Los códigos de invitado de una página, en su propio almacenamiento (ADR 0035). Nunca reciben el
 * código, solo su SHA-256. Anular uno es borrarlo.
 */
export class Invites {
  readonly #sql: SqlStorage;
  constructor(sql: SqlStorage) {
    this.#sql = sql;
  }

  /** `null` si ya hay demasiados. */
  create(input: NewInvite, hash: string, now: number): Invite | null {
    this.#sql.exec(`
      CREATE TABLE IF NOT EXISTS invites (
        id TEXT PRIMARY KEY,
        hash TEXT NOT NULL UNIQUE CHECK (length(hash) = 64),
        label TEXT NOT NULL,
        mode TEXT NOT NULL CHECK (mode IN ('full', 'safe')),
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL CHECK (expires_at > created_at)
      ) STRICT
    `);
    this.#sql.exec('DELETE FROM invites WHERE expires_at <= ?', now);
    if (this.list(now).length >= MAX_INVITES) return null;
    const row = this.#sql
      .exec<Row>(
        `INSERT INTO invites (id, hash, label, mode, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING id, label, mode, created_at, expires_at`,
        newRandomId(),
        hash,
        input.label,
        input.mode,
        now,
        now + input.days * DAY_MS,
      )
      .one();
    return toInvite(row);
  }

  /** Los que valen ahora mismo, primero el último. */
  list(now: number): Invite[] {
    if (!this.#exists()) return [];
    return this.#sql
      .exec<Row>(
        `SELECT id, label, mode, created_at, expires_at FROM invites
         WHERE expires_at > ? ORDER BY created_at DESC, rowid DESC`,
        now,
      )
      .toArray()
      .map(toInvite);
  }

  /** La invitación de un código, si existe y no ha caducado. */
  find(hash: string, now: number): Invite | null {
    if (!this.#exists()) return null;
    const [row] = this.#sql
      .exec<Row>(
        `SELECT id, label, mode, created_at, expires_at FROM invites
         WHERE hash = ? AND expires_at > ?`,
        hash,
        now,
      )
      .toArray();
    return row ? toInvite(row) : null;
  }

  /** Los caducados llevan el nombre que les puso su dueño: no se guardan más de la cuenta. */
  purge(now: number): void {
    if (this.#exists()) this.#sql.exec('DELETE FROM invites WHERE expires_at <= ?', now);
  }

  remove(id: string): boolean {
    return this.#exists() && this.#sql.exec('DELETE FROM invites WHERE id = ?', id).rowsWritten > 0;
  }

  #exists(): boolean {
    return (
      this.#sql
        .exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'invites'")
        .toArray().length > 0
    );
  }
}
