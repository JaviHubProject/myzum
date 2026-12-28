import {
  accountId as accountIdSchema,
  githubLogin,
  pageId as pageIdSchema,
  pageSlug,
} from '@myzum/shared';
import type { AccountId, PageId } from '@myzum/shared';
import { sha256Hex } from '../auth/tokens.ts';
import { newAccountId, newPageId } from '../ids.ts';
import { COPY_MS } from './repos.ts';

/**
 * Acceso al índice global (D1). Reglas (ADR 0001, ESLint):
 * - todo SQL es un literal constante con parámetros `?` y `.bind()`;
 * - las entradas se validan con los esquemas de `@myzum/shared` antes de consultar;
 * - el `pageId` solo sale de aquí, nunca del cliente.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** Cuánto se guarda una dirección que alguien deja, y cuántas por cuenta. */
export const HOLD_MS = 90 * DAY_MS;
const MAX_HELD = 3;
/** Una página de menos tiempo aún no tiene enlaces repartidos que proteger. */
const SETTLED_MS = 7 * DAY_MS;
/** Cuánto dura el veto de quien borra la cuenta con su página retirada, y el de su dirección. */
export const BAN_MS = 365 * DAY_MS;

export class SlugUnavailableError extends Error {
  override readonly name = 'SlugUnavailableError';
}

/** Dos primeros guardados a la vez: el segundo se encuentra la página hecha. */
export class PageExistsError extends Error {
  override readonly name = 'PageExistsError';
}

export class InvalidInputError extends Error {
  override readonly name = 'InvalidInputError';
}

const isUniqueViolation = (err: unknown) =>
  err instanceof Error && /UNIQUE constraint failed/.test(err.message);

export async function createAccount(
  db: D1Database,
  input: { githubUserId: number; githubLogin: string },
  now: number,
): Promise<AccountId> {
  const login = githubLogin.safeParse(input.githubLogin);
  if (!Number.isSafeInteger(input.githubUserId) || input.githubUserId <= 0 || !login.success) {
    throw new InvalidInputError('cuenta inválida');
  }
  const id = newAccountId();
  await db
    .prepare(
      'INSERT INTO accounts (id, github_user_id, github_login, created_at) VALUES (?, ?, ?, ?)',
    )
    .bind(id, input.githubUserId, login.data, now)
    .run();
  return id;
}

/** La cuenta de quien entra con GitHub: la crea la primera vez y pone al día su nombre. */
export async function accountForGithub(
  db: D1Database,
  user: { id: number; login: string },
  now: number,
): Promise<AccountId> {
  // En una sola orden: dos pestañas entrando a la vez no pueden chocar.
  const row = await db
    .prepare(
      `INSERT INTO accounts (id, github_user_id, github_login, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (github_user_id) DO UPDATE SET github_login = excluded.github_login
       RETURNING id`,
    )
    .bind(newAccountId(), user.id, user.login, now)
    .first<{ id: string }>();
  return accountIdSchema.parse(row?.id);
}

/** Dirección de la página de una cuenta y si la han retirado, o null si aún no tiene. */
export async function addressOf(
  db: D1Database,
  account: AccountId,
): Promise<{ slug: string; blocked: boolean } | null> {
  const row = await db
    .prepare('SELECT slug, blocked_at FROM pages WHERE account_id = ?')
    .bind(account)
    .first<{ slug: string; blocked_at: number | null }>();
  return row && { slug: row.slug, blocked: row.blocked_at !== null };
}

/** Si esta persona puede entrar: ya tiene cuenta, o puede abrir una. `most`, el tope de cuentas. */
export async function mayOpen(
  db: D1Database,
  githubUserId: number,
  most: number,
  now: number,
): Promise<'yes' | 'full' | 'banned'> {
  // De paso, lo que ya ha cumplido su plazo se borra de verdad.
  const [, , , found] = await db.batch<{ known: number; banned: number; total: number }>([
    db.prepare('DELETE FROM held_slugs WHERE until <= ?').bind(now),
    db.prepare('DELETE FROM bans WHERE until <= ?').bind(now),
    db.prepare('DELETE FROM public_repos WHERE read_at <= ?').bind(now - COPY_MS),
    db
      .prepare(
        `SELECT EXISTS (SELECT 1 FROM accounts WHERE github_user_id = ?1) AS known,
         EXISTS (SELECT 1 FROM bans WHERE github_user_id = ?1 AND until > ?2) AS banned,
         (SELECT count(*) FROM accounts) AS total`,
      )
      .bind(githubUserId, now),
  ]);
  const row = found?.results[0];
  if (row?.known === 1) return 'yes';
  if (!row || row.banned === 1) return 'banned';
  return row.total < most ? 'yes' : 'full';
}

/** La página de una cuenta. La cuenta sale siempre de una sesión (ADR 0001). */
export async function pageOfAccount(
  db: D1Database,
  account: AccountId,
): Promise<{ id: PageId; slug: string } | null> {
  const row = await db
    .prepare('SELECT id, slug FROM pages WHERE account_id = ?')
    .bind(account)
    .first<{ id: string; slug: string }>();
  return row && { id: pageIdSchema.parse(row.id), slug: row.slug };
}

/**
 * Cambia la dirección de la página de una cuenta, solo si sigue siendo `from`. Devuelve si lo ha
 * hecho: si no, otra petición la ha cambiado antes. La anterior queda guardada para esa cuenta.
 */
export async function renamePage(
  db: D1Database,
  account: AccountId,
  from: string,
  rawSlug: string,
  now: number,
): Promise<boolean> {
  const slug = pageSlug.safeParse(rawSlug);
  if (!slug.success) throw new SlugUnavailableError('slug no disponible');
  const who = await githubIdOf(db, account);
  if (await isHeld(db, slug.data, who, now)) throw new SlugUnavailableError('guardada');
  try {
    const moved = db
      .prepare('UPDATE pages SET slug = ? WHERE account_id = ? AND slug = ?')
      .bind(slug.data, account, from);
    // Solo si se ha cambiado de verdad: si no, la de antes sigue en uso.
    const hold = db
      .prepare(
        `INSERT INTO held_slugs (slug, account_id, owner, until)
         SELECT ?1, ?2, ?3, ?4 WHERE changes() > 0
         ON CONFLICT (slug) DO UPDATE SET account_id = excluded.account_id, owner = excluded.owner,
           until = excluded.until`,
      )
      .bind(from, account, await heldBy(from, who), now + HOLD_MS);
    // Las últimas y ninguna más: cambiar mucho de dirección no sirve para quedarse con todas.
    const trim = db
      .prepare(
        `DELETE FROM held_slugs WHERE slug = ?1 OR (account_id = ?2 AND slug NOT IN (
           SELECT slug FROM held_slugs WHERE account_id = ?2 AND slug <> ?1
           ORDER BY until DESC LIMIT ?3))`,
      )
      .bind(slug.data, account, MAX_HELD);
    const [done] = await db.batch([moved, hold, trim]);
    return (done?.meta.changes ?? 0) > 0;
  } catch (err) {
    if (isUniqueViolation(err)) throw new SlugUnavailableError('slug no disponible');
    throw err;
  }
}

const githubIdOf = async (db: D1Database, account: AccountId): Promise<number> =>
  (await db
    .prepare('SELECT github_user_id FROM accounts WHERE id = ?')
    .bind(account)
    .first<number>('github_user_id')) ?? 0;
const heldBy = (slug: string, githubUserId: number) => sha256Hex(`dejada:${slug}:${githubUserId}`);

/** ¿La ha dejado hace poco otra persona? */
async function isHeld(
  db: D1Database,
  slug: string,
  githubUserId: number,
  now: number,
): Promise<boolean> {
  const row = await db
    .prepare('SELECT owner FROM held_slugs WHERE slug = ? AND until > ?')
    .bind(slug, now)
    .first<{ owner: string | null }>();
  return row !== null && row.owner !== (await heldBy(slug, githubUserId));
}

/**
 * Borra la cuenta, su página del índice y todas sus sesiones. Devuelve la página que tenía justo
 * en ese momento, que pudo nacer mientras se borraba. Su dirección se guarda un tiempo sin decir de
 * quién era. Si la página estaba retirada, además queda el veto: su número de GitHub y nada más.
 */
export async function deleteAccount(
  db: D1Database,
  account: AccountId,
  now: number,
): Promise<PageId | null> {
  const before = await pageOfAccount(db, account);
  const owner = before && (await heldBy(before.slug, await githubIdOf(db, account)));
  const [, , pages] = await db.batch<{ id: string }>([
    db
      .prepare(
        `INSERT INTO bans (github_user_id, until)
         SELECT a.github_user_id, ?2 FROM pages p JOIN accounts a ON a.id = p.account_id
         WHERE a.id = ?1 AND p.blocked_at IS NOT NULL
         ON CONFLICT (github_user_id) DO UPDATE SET until = excluded.until`,
      )
      .bind(account, now + BAN_MS),
    db
      .prepare(
        `INSERT INTO held_slugs (slug, account_id, owner, until)
         SELECT slug, NULL, iif(blocked_at IS NULL AND slug = ?4, ?5, NULL),
           iif(blocked_at IS NULL, ?2, ?3) FROM pages
         WHERE account_id = ?1 AND (blocked_at IS NOT NULL OR created_at <= ?6)
         ON CONFLICT (slug) DO UPDATE SET account_id = NULL, owner = excluded.owner,
           until = excluded.until`,
      )
      .bind(account, now + HOLD_MS, now + BAN_MS, before?.slug ?? '', owner, now - SETTLED_MS),
    db.prepare('DELETE FROM pages WHERE account_id = ? RETURNING id').bind(account),
    db.prepare('DELETE FROM accounts WHERE id = ?').bind(account),
  ]);
  const id = pageIdSchema.safeParse(pages?.results[0]?.id);
  return id.success ? id.data : null;
}

/**
 * Crea la página de una cuenta. El slug pasa por `pageSlug` (formato y lista de
 * reservados) y la base de datos repite la comprobación de formato y unicidad.
 * Reservado, guardado y ocupado dan el mismo error: no revela cuál de ellos es.
 */
export async function createPage(
  db: D1Database,
  accountId: AccountId,
  rawSlug: string,
  now: number,
): Promise<PageId> {
  const slug = pageSlug.safeParse(rawSlug);
  if (!slug.success) throw new SlugUnavailableError('slug no disponible');
  const who = await githubIdOf(db, accountId);
  if (await isHeld(db, slug.data, who, now)) throw new SlugUnavailableError('guardada');
  const id = newPageId();
  try {
    await db
      .prepare('INSERT INTO pages (id, account_id, slug, created_at) VALUES (?, ?, ?, ?)')
      .bind(id, accountId, slug.data, now)
      .run();
  } catch (err) {
    if (err instanceof Error && err.message.includes('pages.account_id')) {
      throw new PageExistsError('la cuenta ya tiene página');
    }
    if (isUniqueViolation(err)) throw new SlugUnavailableError('slug no disponible');
    throw err;
  }
  return id;
}

/**
 * Resuelve un slug público a su `pageId`. Un slug inválido no llega a consultar, y una página
 * retirada es como si no existiera.
 */
export async function pageIdBySlug(db: D1Database, rawSlug: string): Promise<PageId | null> {
  const slug = pageSlug.safeParse(rawSlug);
  if (!slug.success) return null;
  const row = await db
    .prepare('SELECT id FROM pages WHERE slug = ? AND blocked_at IS NULL')
    .bind(slug.data)
    .first<{ id: string }>();
  if (!row) return null;
  const id = pageIdSchema.safeParse(row.id);
  return id.success ? id.data : null;
}

/** Como `pageIdBySlug`, y además de quién es, por su id de GitHub. */
export async function ownedPageBySlug(
  db: D1Database,
  rawSlug: string,
): Promise<{ id: PageId; ownerId: number } | null> {
  const slug = pageSlug.safeParse(rawSlug);
  if (!slug.success) return null;
  const row = await db
    .prepare(
      `SELECT p.id, a.github_user_id FROM pages p JOIN accounts a ON a.id = p.account_id
       WHERE p.slug = ? AND p.blocked_at IS NULL`,
    )
    .bind(slug.data)
    .first<{ id: string; github_user_id: number }>();
  const id = pageIdSchema.safeParse(row?.id);
  return row && id.success ? { id: id.data, ownerId: row.github_user_id } : null;
}

/** Cualquier página, también retirada. Solo para moderar. */
export async function anyPageBySlug(db: D1Database, rawSlug: string): Promise<PageId | null> {
  const slug = pageSlug.safeParse(rawSlug);
  if (!slug.success) return null;
  const id = await db.prepare('SELECT id FROM pages WHERE slug = ?').bind(slug.data).first('id');
  const page = pageIdSchema.safeParse(id);
  return page.success ? page.data : null;
}
