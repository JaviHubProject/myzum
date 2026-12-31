import {
  CREW_CODE_MS,
  crewAi,
  MAX_CREW_KEYS,
  officePlan,
  pageId as pageIdSchema,
} from '@myzum/shared';
import type { CrewAi, CrewKey, OfficePlan, PageId, WaitingPlan } from '@myzum/shared';
import { newRandomId } from '../ids.ts';

/** Las llaves de equipo de una página (ADR 0045). Aquí nunca llega la llave, solo su SHA-256. */
export async function crewKeysOf(db: D1Database, page: PageId): Promise<CrewKey[]> {
  const { results } = await db
    .prepare(
      `SELECT id, project_id, ai, created_at FROM crew_keys WHERE page_id = ?
       ORDER BY created_at DESC LIMIT ?`,
    )
    .bind(page, MAX_CREW_KEYS)
    .all<{ id: string; project_id: string; ai: string; created_at: number }>();
  return results.map((r) => ({
    id: r.id,
    projectId: r.project_id,
    ai: crewAi.parse(r.ai),
    createdAt: r.created_at,
  }));
}

/** `null` si ya hay demasiadas o si esa llave ya la tiene alguien. */
export async function addCrewKey(
  db: D1Database,
  page: PageId,
  input: { projectId: string; ai: CrewAi; hash: string },
  now: number,
): Promise<CrewKey | null> {
  // En una sola orden: dos a la vez no pueden pasar del tope.
  const row = await db
    .prepare(
      `INSERT INTO crew_keys (hash, id, page_id, project_id, created_at, ai)
       SELECT ?1, ?2, ?3, ?4, ?5, ?7
       WHERE (SELECT count(*) FROM crew_keys WHERE page_id = ?3) < ?6
       ON CONFLICT (hash) DO NOTHING RETURNING id`,
    )
    .bind(input.hash, newRandomId(), page, input.projectId, now, MAX_CREW_KEYS, input.ai)
    .first<{ id: string }>();
  return row && { id: row.id, projectId: input.projectId, ai: input.ai, createdAt: now };
}

/** Olvida lo de los edificios que ya no están: nadie podría verlo para anularlo. */
export async function tidyCrewKeys(
  db: D1Database,
  page: PageId,
  projects: readonly string[],
): Promise<void> {
  const kept = JSON.stringify(projects);
  await db.batch([
    db
      .prepare(
        `DELETE FROM crew_keys
       WHERE page_id = ? AND project_id NOT IN (SELECT value FROM json_each(?))`,
      )
      .bind(page, kept),
    db
      .prepare(
        `DELETE FROM crew_codes
       WHERE page_id = ? AND project_id NOT IN (SELECT value FROM json_each(?))`,
      )
      .bind(page, kept),
    db
      .prepare(
        `DELETE FROM crew_plans
       WHERE page_id = ? AND project_id NOT IN (SELECT value FROM json_each(?))`,
      )
      .bind(page, kept),
  ]);
}

/** Solo borra si es de esa página. Devuelve de qué edificio era. */
export async function dropCrewKey(
  db: D1Database,
  page: PageId,
  id: string,
): Promise<string | null> {
  const row = await db
    .prepare('DELETE FROM crew_keys WHERE page_id = ? AND id = ? RETURNING project_id')
    .bind(page, id)
    .first<{ project_id: string }>();
  // Con la llave se va también lo que haya propuesto.
  if (row) await dropPlan(db, page, row.project_id);
  return row?.project_id ?? null;
}

/** De qué página y proyecto es una llave, y de quién, para saber si sigue invitado. */
export async function crewOf(
  db: D1Database,
  hash: string,
): Promise<{ page: PageId; slug: string; projectId: string; ownerId: number } | null> {
  const row = await db
    .prepare(
      `SELECT k.page_id, p.slug, k.project_id, a.github_user_id FROM crew_keys k
       JOIN pages p ON p.id = k.page_id JOIN accounts a ON a.id = p.account_id
       WHERE k.hash = ? AND p.blocked_at IS NULL`,
    )
    .bind(hash)
    .first<{ page_id: string; slug: string; project_id: string; github_user_id: number }>();
  return (
    row && {
      page: pageIdSchema.parse(row.page_id),
      slug: row.slug,
      projectId: row.project_id,
      ownerId: row.github_user_id,
    }
  );
}

/** Deja un código preparado para ese edificio. El anterior, si no se usó, deja de valer. */
export async function addCrewCode(
  db: D1Database,
  page: PageId,
  input: { projectId: string; ai: CrewAi; hash: string },
  now: number,
): Promise<void> {
  await db.batch([
    db.prepare('DELETE FROM crew_codes WHERE expires_at <= ?').bind(now),
    // Se va a pedir una oficina nueva: la que hubiera sin ver no puede hacerse pasar por ella.
    db
      .prepare('DELETE FROM crew_plans WHERE page_id = ? AND project_id = ?')
      .bind(page, input.projectId),
    db
      .prepare(
        `INSERT INTO crew_codes (hash, page_id, project_id, ai, expires_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (page_id, project_id) DO UPDATE
         SET hash = excluded.hash, ai = excluded.ai, expires_at = excluded.expires_at`,
      )
      .bind(input.hash, page, input.projectId, input.ai, now + CREW_CODE_MS),
  ]);
}

/** Gasta un código: el segundo que llegue con él ya no lo encuentra. */
export async function takeCrewCode(
  db: D1Database,
  hash: string,
  now: number,
): Promise<{ page: PageId; slug: string; projectId: string; ai: CrewAi; ownerId: number } | null> {
  const row = await db
    .prepare('DELETE FROM crew_codes WHERE hash = ? RETURNING page_id, project_id, ai, expires_at')
    .bind(hash)
    .first<{ page_id: string; project_id: string; ai: string; expires_at: number }>();
  if (!row || row.expires_at <= now) return null;
  const owner = await db
    .prepare(
      `SELECT p.slug, a.github_user_id FROM pages p JOIN accounts a ON a.id = p.account_id
       WHERE p.id = ? AND p.blocked_at IS NULL`,
    )
    .bind(row.page_id)
    .first<{ slug: string; github_user_id: number }>();
  return (
    owner && {
      page: pageIdSchema.parse(row.page_id),
      slug: owner.slug,
      projectId: row.project_id,
      ai: crewAi.parse(row.ai),
      ownerId: owner.github_user_id,
    }
  );
}

/** Guarda la propuesta de un edificio en lugar de la que hubiera. */
export async function keepPlan(
  db: D1Database,
  page: PageId,
  projectId: string,
  plan: OfficePlan,
  now: number,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO crew_plans (page_id, project_id, plan, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (page_id, project_id) DO UPDATE
       SET plan = excluded.plan, created_at = excluded.created_at`,
    )
    .bind(page, projectId, JSON.stringify(plan), now)
    .run();
}

export async function plansOf(db: D1Database, page: PageId): Promise<WaitingPlan[]> {
  const { results } = await db
    .prepare('SELECT project_id, plan FROM crew_plans WHERE page_id = ? LIMIT 50')
    .bind(page)
    .all<{ project_id: string; plan: string }>();
  // Se comprueba también al leer: una que ya no valga no deja sin las demás.
  return results.flatMap((r) => {
    const plan = officePlan.safeParse(JSON.parse(r.plan));
    return plan.success ? [{ projectId: r.project_id, plan: plan.data }] : [];
  });
}

export async function dropPlan(db: D1Database, page: PageId, projectId: string): Promise<void> {
  await db
    .prepare('DELETE FROM crew_plans WHERE page_id = ? AND project_id = ?')
    .bind(page, projectId)
    .run();
}
