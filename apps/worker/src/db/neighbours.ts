import { MAX_NEIGHBOURS, neighbour, pageId, pageSlug } from '@myzum/shared';
import { sha256Hex } from '../auth/tokens.ts';
import type { AccountId, Neighbour, PageId, Reported, ReportReason } from '@myzum/shared';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Denuncias al día que se apuntan de una página por el mismo motivo: con eso ya sale arriba. */
export const MAX_SAME_PER_DAY = 20;
/** Y en total. Una sola página no puede llenarlo: así las demás no se pierden. */
export const MAX_REPORTS_PER_DAY = 2000;
const REPORTS_KEPT_DAYS = 90;

/**
 * Lo que hace falta para Explorar, copiado de la página cada vez que se guarda. `revision` es la de
 * ese guardado: si llega tarde, no pisa a uno posterior.
 */
export async function describePage(
  db: D1Database,
  account: AccountId,
  revision: number,
  o: { listed: boolean; name: string; title: string },
): Promise<void> {
  await db
    .prepare(
      `UPDATE pages SET listed = ?1, name = ?2, title = ?3, described = ?5
       WHERE account_id = ?4 AND described < ?5`,
    )
    .bind(Number(o.listed), o.name, o.title, account, revision)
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
         ON CONFLICT (page_id, reason, day) DO UPDATE SET count = count + 1 WHERE count < ?5`,
      )
      .bind(page, reason, day, MAX_REPORTS_PER_DAY, MAX_SAME_PER_DAY),
  ]);
}

interface Row {
  id: string;
  slug: string;
  name: string;
  title: string;
  blocked_at: number | null;
  reason: ReportReason | null;
  n: number | null;
}

/**
 * Distingue una página de otra que luego use la misma dirección, sin enseñar su id: con ella se
 * modera justo la que se ha visto.
 */
export const markOf = async (page: PageId): Promise<string> =>
  (await sha256Hex(`moderar:${page}`)).slice(0, 32);

async function group(rows: readonly Row[]): Promise<Reported[]> {
  const pages = new Map<string, Reported>();
  for (const { id, slug, name, title, blocked_at, reason, n } of rows) {
    const page = pages.get(id) ?? {
      slug,
      name,
      title,
      mark: await markOf(pageId.parse(id)),
      blocked: blocked_at !== null,
      reasons: {},
    };
    if (reason) page.reasons[reason] = n ?? 0;
    pages.set(id, page);
  }
  return [...pages.values()];
}

/** Lo denunciado y lo retirado, primero lo más denunciado. */
export async function reported(db: D1Database, now: number): Promise<Reported[]> {
  const old = Math.floor(now / DAY_MS) - REPORTS_KEPT_DAYS;
  const [, found] = await db.batch<Row>([
    db.prepare('DELETE FROM reports WHERE day < ?').bind(old),
    db.prepare(
      `SELECT p.id, p.slug, p.name, p.title, p.blocked_at, r.reason, sum(r.count) AS n
       FROM pages p LEFT JOIN reports r ON r.page_id = p.id
       WHERE r.page_id IS NOT NULL OR p.blocked_at IS NOT NULL
       GROUP BY p.id, r.reason
       ORDER BY sum(sum(r.count)) OVER (PARTITION BY p.id) DESC, p.id LIMIT 500`,
    ),
  ]);
  return group(found?.results ?? []);
}

/** Una página por su dirección, la hayan denunciado o no. Solo para moderar. */
export async function toModerate(db: D1Database, rawSlug: string): Promise<Reported | null> {
  const slug = pageSlug.safeParse(rawSlug);
  if (!slug.success) return null;
  const { results } = await db
    .prepare(
      `SELECT p.id, p.slug, p.name, p.title, p.blocked_at, r.reason, sum(r.count) AS n
       FROM pages p LEFT JOIN reports r ON r.page_id = p.id
       WHERE p.slug = ? GROUP BY p.id, r.reason`,
    )
    .bind(slug.data)
    .all<Row>();
  return (await group(results))[0] ?? null;
}

/** Retira una página o la devuelve, y apunta quién lo ha hecho. Al devolverla, se olvidan sus denuncias. */
export async function setBlocked(
  db: D1Database,
  page: PageId,
  blocked: boolean,
  by: number,
  now: number,
): Promise<void> {
  const log = [
    db
      .prepare('INSERT INTO moderation (at, by_github_id, page_id, blocked) VALUES (?, ?, ?, ?)')
      .bind(now, by, page, Number(blocked)),
    db.prepare('DELETE FROM moderation WHERE at < ?').bind(now - 365 * DAY_MS),
  ];
  const update = db
    .prepare('UPDATE pages SET blocked_at = ? WHERE id = ?')
    .bind(blocked ? now : null, page);
  const seen = db.prepare('DELETE FROM reports WHERE page_id = ?').bind(page);
  await db.batch(blocked ? [update, ...log] : [update, seen, ...log]);
}
