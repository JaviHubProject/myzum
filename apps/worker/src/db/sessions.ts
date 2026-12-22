import { accountId as accountIdSchema } from '@myzum/shared';
import type { AccountId } from '@myzum/shared';

/** Sesiones abiertas a la vez por cuenta: las más antiguas se cierran. */
export const MAX_SESSIONS = 10;

/** Guarda la sesión y, de paso, tira las caducadas y las que sobran de esa cuenta. */
export async function insertSession(
  db: D1Database,
  tokenHash: string,
  account: AccountId,
  now: number,
  expiresAt: number,
): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at <= ? AND account_id = ?').bind(now, account),
    db
      .prepare(
        'INSERT INTO sessions (token_hash, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
      )
      .bind(tokenHash, account, now, expiresAt),
    db
      .prepare(
        `DELETE FROM sessions WHERE account_id = ?1 AND token_hash NOT IN (
           SELECT token_hash FROM sessions WHERE account_id = ?1
           ORDER BY created_at DESC, rowid DESC LIMIT ?2)`,
      )
      .bind(account, MAX_SESSIONS),
  ]);
}

/** De quién es una sesión viva. Es la única forma de saber qué cuenta hace una petición. */
export async function sessionAccount(
  db: D1Database,
  tokenHash: string,
  now: number,
): Promise<{ accountId: AccountId; githubUserId: number; login: string } | null> {
  const row = await db
    .prepare(
      `SELECT a.id, a.github_user_id, a.github_login FROM sessions s
       JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .bind(tokenHash, now)
    .first<{ id: string; github_user_id: number; github_login: string }>();
  const id = accountIdSchema.safeParse(row?.id);
  if (!row || !id.success) return null;
  return { accountId: id.data, githubUserId: row.github_user_id, login: row.github_login };
}

export async function deleteSession(db: D1Database, tokenHash: string): Promise<void> {
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
}
