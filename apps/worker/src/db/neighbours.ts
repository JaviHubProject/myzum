import { MAX_NEIGHBOURS, neighbour } from '@myzum/shared';
import type { AccountId, Neighbour, PageId, Reported, ReportReason } from '@myzum/shared';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Denuncias al día que se apuntan, en total: a partir de ahí ya se sabe que hay que mirar. */
export const MAX_REPORTS_PER_DAY = 300;
const REPORTS_KEPT_DAYS = 90;

/** Lo que hace falta para Explorar, copiado de la página cada vez que se guarda. */
export async function describePage(
  db: D1Database,
  account: AccountId,
  o: { listed: boolean; name: string; title: string },
): Promise<void> {
  await db
    .prepare(
      `UPDATE pages SET listed = ?1, name = ?2, title = ?3 WHERE account_id = ?4
       AND (listed <> ?1 OR name <> ?2 OR title <> ?3)`,
    )
    .bind(Number(o.listed), o.name, o.title, account)
    .run();
}

/** Las últimas ciudades de quien ha querido salir. */
export async function neighbours(db: D1Database): Promise<Neighbour[]> {
  const { results } = await db
    .prepare(
      `SELECT slug, name, title FROM pages WHERE listed = 1 AND blocked_at IS NULL
       ORDER BY created_at DESC LIMIT ?`,
    )
    .bind(MAX_NEIGHBOURS)
    .all();
  return results.flatMap((row) => {
    const page = neighbour.safeParse(row);
    return page.success ? [page.data] : [];
  });
}

/** Apunta una denuncia, mientras no sean ya demasiadas. */
export async function report(
  db: D1Database,
  page: PageId,
  reason: ReportReason,
  now: number,
): Promise<void> {
  const day = Math.floor(now / DAY_MS);
  await db.batch([
    db.prepare('DELETE FROM reports WHERE day < ?').bind(day - REPORTS_KEPT_DAYS),
    db
      .prepare(
        `INSERT INTO reports (page_id, reason, day)
         SELECT ?1, ?2, ?3 WHERE
           (SELECT coalesce(sum(count), 0) FROM reports WHERE day = ?3) < ?4
         ON CONFLICT (page_id, reason, day) DO UPDATE SET count = count + 1`,
      )
      .bind(page, reason, day, MAX_REPORTS_PER_DAY),
  ]);
}

/** Lo denunciado y lo retirado, primero lo más denunciado. */
export async function reported(db: D1Database): Promise<Reported[]> {
  const { results } = await db
    .prepare(
      `SELECT p.slug, p.name, p.title, p.blocked_at, r.reason, sum(r.count) AS n
       FROM pages p LEFT JOIN reports r ON r.page_id = p.id
       WHERE r.page_id IS NOT NULL OR p.blocked_at IS NOT NULL
       GROUP BY p.id, r.reason LIMIT 500`,
    )
    .all<{
      slug: string;
      name: string;
      title: string;
      blocked_at: number | null;
      reason: ReportReason | null;
      n: number | null;
    }>();
  const pages = new Map<string, Reported>();
  for (const row of results) {
    const { slug, name, title } = row;
    const page = pages.get(slug) ?? {
      slug,
      name,
      title,
      blocked: row.blocked_at !== null,
      reasons: {},
    };
    if (row.reason) page.reasons[row.reason] = row.n ?? 0;
    pages.set(slug, page);
  }
  const total = (p: Reported) => Object.values(p.reasons).reduce((n, x) => n + x, 0);
  return [...pages.values()].sort((a, b) => total(b) - total(a));
}

/** Retira una página o la devuelve. Al devolverla, sus denuncias se dan por vistas. */
export async function setBlocked(
  db: D1Database,
  page: PageId,
  blocked: boolean,
  now: number,
): Promise<void> {
  const update = db
    .prepare('UPDATE pages SET blocked_at = ? WHERE id = ?')
    .bind(blocked ? now : null, page);
  const seen = db.prepare('DELETE FROM reports WHERE page_id = ?').bind(page);
  await db.batch(blocked ? [update] : [update, seen]);
}
