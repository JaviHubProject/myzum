import { pageId as pageIdSchema } from '@myzum/shared';
import type { AccountId, PageId, RepoFacts } from '@myzum/shared';

/** Repos por cuenta en la lista del editor. */
const MAX_LISTED = 300;

/**
 * La página de la persona dueña de un repo, y si lo apuntado sobre ese repo sigue siendo verdad.
 * `ownerId` sale de un aviso firmado por GitHub (ADR 0034), nunca de una config.
 */
export async function pageOfOwner(
  db: D1Database,
  ownerId: number,
  installationId: number,
  repo: RepoFacts,
): Promise<{ page: PageId | null; known: boolean } | null> {
  const row = await db
    .prepare(
      `SELECT p.id, r.name, r.private, r.installation_id FROM accounts a
       LEFT JOIN pages p ON p.account_id = a.id
       LEFT JOIN github_repos r ON r.repo_id = ? AND r.github_user_id = a.github_user_id
       WHERE a.github_user_id = ?`,
    )
    .bind(repo.id, ownerId)
    .first<{
      id: string | null;
      name: string | null;
      private: number | null;
      installation_id: number | null;
    }>();
  if (!row) return null;
  return {
    page: row.id === null ? null : pageIdSchema.parse(row.id),
    known:
      row.name === repo.name &&
      row.private === Number(repo.private) &&
      row.installation_id === installationId,
  };
}

/** Apunta repos de una persona que ya tiene cuenta. De quien no la tiene no se guarda nada. */
export async function saveRepos(
  db: D1Database,
  ownerId: number,
  installationId: number,
  repos: readonly RepoFacts[],
): Promise<void> {
  if (!repos.length) return;
  await db
    .prepare(
      `INSERT INTO github_repos (repo_id, github_user_id, installation_id, name, private)
       SELECT value ->> 'id', ?1, ?2, value ->> 'name', value ->> 'private'
       FROM json_each(?3)
       WHERE EXISTS (SELECT 1 FROM accounts WHERE github_user_id = ?1)
       ON CONFLICT (repo_id) DO UPDATE SET
         github_user_id = excluded.github_user_id,
         installation_id = excluded.installation_id,
         name = excluded.name,
         private = excluded.private
       WHERE (github_user_id, installation_id, name, private) IS NOT
         (excluded.github_user_id, excluded.installation_id, excluded.name, excluded.private)`,
    )
    .bind(ownerId, installationId, JSON.stringify(repos))
    .run();
}

/** La página de una persona, por su id de GitHub. Como arriba: solo con un id firmado. */
export async function pageOfGithub(db: D1Database, ownerId: number): Promise<PageId | null> {
  const id = await db
    .prepare(
      `SELECT p.id FROM pages p JOIN accounts a ON a.id = p.account_id WHERE a.github_user_id = ?`,
    )
    .bind(ownerId)
    .first<string>('id');
  return id === null ? null : pageIdSchema.parse(id);
}

/** Solo borra los de esa persona, diga lo que diga la lista. */
export async function forgetRepos(
  db: D1Database,
  ownerId: number,
  ids: readonly number[],
): Promise<void> {
  if (!ids.length) return;
  await db
    .prepare(
      `DELETE FROM github_repos WHERE github_user_id = ?
       AND repo_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(ownerId, JSON.stringify(ids))
    .run();
}

export async function reposOfInstallation(
  db: D1Database,
  ownerId: number,
  installationId: number,
): Promise<number[]> {
  const { results } = await db
    .prepare('SELECT repo_id FROM github_repos WHERE github_user_id = ? AND installation_id = ?')
    .bind(ownerId, installationId)
    .all<{ repo_id: number }>();
  return results.map((r) => r.repo_id);
}

export async function forgetInstallation(
  db: D1Database,
  ownerId: number,
  installationId: number,
): Promise<void> {
  await db
    .prepare('DELETE FROM github_repos WHERE github_user_id = ? AND installation_id = ?')
    .bind(ownerId, installationId)
    .run();
}

/** Los repos que su dueño puede conectar a un proyecto. */
export async function reposOf(db: D1Database, account: AccountId): Promise<RepoFacts[]> {
  const { results } = await db
    .prepare(
      `SELECT r.repo_id AS id, r.name, r.private FROM github_repos r
       JOIN accounts a ON a.github_user_id = r.github_user_id
       WHERE a.id = ? ORDER BY r.name COLLATE NOCASE LIMIT ?`,
    )
    .bind(account, MAX_LISTED)
    .all<{ id: number; name: string; private: number }>();
  return results.map((r) => ({ id: r.id, name: r.name, private: r.private === 1 }));
}
