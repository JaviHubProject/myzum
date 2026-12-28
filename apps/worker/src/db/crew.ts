import { MAX_CREW_KEYS, pageId as pageIdSchema } from '@myzum/shared';
import type { CrewKey, PageId } from '@myzum/shared';
import { newRandomId } from '../ids.ts';

/** Las llaves de equipo de una página (ADR 0045). Aquí nunca llega la llave, solo su SHA-256. */
export async function crewKeysOf(db: D1Database, page: PageId): Promise<CrewKey[]> {
  const { results } = await db
    .prepare(
      `SELECT id, project_id, created_at FROM crew_keys WHERE page_id = ?
       ORDER BY created_at DESC LIMIT ?`,
    )
    .bind(page, MAX_CREW_KEYS)
    .all<{ id: string; project_id: string; created_at: number }>();
  return results.map((r) => ({ id: r.id, projectId: r.project_id, createdAt: r.created_at }));
}

/** `null` si ya hay demasiadas o si esa llave ya la tiene alguien. */
export async function addCrewKey(
  db: D1Database,
  page: PageId,
  input: { projectId: string; hash: string },
  now: number,
): Promise<CrewKey | null> {
  // En una sola orden: dos a la vez no pueden pasar del tope.
  const row = await db
    .prepare(
      `INSERT INTO crew_keys (hash, id, page_id, project_id, created_at)
       SELECT ?1, ?2, ?3, ?4, ?5
       WHERE (SELECT count(*) FROM crew_keys WHERE page_id = ?3) < ?6
       ON CONFLICT (hash) DO NOTHING RETURNING id`,
    )
    .bind(input.hash, newRandomId(), page, input.projectId, now, MAX_CREW_KEYS)
    .first<{ id: string }>();
  return row && { id: row.id, projectId: input.projectId, createdAt: now };
}

/** Solo borra si es de esa página. */
export async function dropCrewKey(db: D1Database, page: PageId, id: string): Promise<boolean> {
  const { meta } = await db
    .prepare('DELETE FROM crew_keys WHERE page_id = ? AND id = ?')
    .bind(page, id)
    .run();
  return meta.changes > 0;
}

/** De qué página y proyecto es una llave, y de quién, para saber si sigue invitado. */
export async function crewOf(
  db: D1Database,
  hash: string,
): Promise<{ page: PageId; projectId: string; ownerId: number } | null> {
  const row = await db
    .prepare(
      `SELECT k.page_id, k.project_id, a.github_user_id FROM crew_keys k
       JOIN pages p ON p.id = k.page_id JOIN accounts a ON a.id = p.account_id
       WHERE k.hash = ? AND p.blocked_at IS NULL`,
    )
    .bind(hash)
    .first<{ page_id: string; project_id: string; github_user_id: number }>();
  return (
    row && {
      page: pageIdSchema.parse(row.page_id),
      projectId: row.project_id,
      ownerId: row.github_user_id,
    }
  );
}
