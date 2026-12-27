import {
  accountId as accountIdSchema,
  githubLogin,
  pageId as pageIdSchema,
  pageSlug,
} from '@myzum/shared';
import type { AccountId, PageId } from '@myzum/shared';
import { newAccountId, newPageId } from '../ids.ts';

/**
 * Acceso al índice global (D1). Reglas (ADR 0001, ESLint):
 * - todo SQL es un literal constante con parámetros `?` y `.bind()`;
 * - las entradas se validan con los esquemas de `@myzum/shared` antes de consultar;
 * - el `pageId` solo sale de aquí, nunca del cliente.
 */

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

/** ¿Cabe otra cuenta? Una persona que ya la tiene entra siempre. */
export async function hasRoom(
  db: D1Database,
  githubUserId: number,
  most: number,
): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM accounts WHERE github_user_id = ?) AS known,
         (SELECT count(*) FROM accounts) AS total`,
    )
    .bind(githubUserId)
    .first<{ known: number; total: number }>();
  return row !== null && (row.known === 1 || row.total < most);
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
 * hecho: si no, otra petición la ha cambiado antes. La anterior queda libre.
 */
export async function renamePage(
  db: D1Database,
  account: AccountId,
  from: string,
  rawSlug: string,
): Promise<boolean> {
  const slug = pageSlug.safeParse(rawSlug);
  if (!slug.success) throw new SlugUnavailableError('slug no disponible');
  try {
    const { meta } = await db
      .prepare('UPDATE pages SET slug = ? WHERE account_id = ? AND slug = ?')
      .bind(slug.data, account, from)
      .run();
    return meta.changes > 0;
  } catch (err) {
    if (isUniqueViolation(err)) throw new SlugUnavailableError('slug no disponible');
    throw err;
  }
}

/**
 * Borra la cuenta, su página del índice y todas sus sesiones. Devuelve la página que tenía justo
 * en ese momento, que pudo nacer mientras se borraba.
 */
export async function deleteAccount(db: D1Database, account: AccountId): Promise<PageId | null> {
  const [pages] = await db.batch<{ id: string }>([
    db.prepare('DELETE FROM pages WHERE account_id = ? RETURNING id').bind(account),
    db.prepare('DELETE FROM accounts WHERE id = ?').bind(account),
  ]);
  const id = pageIdSchema.safeParse(pages?.results[0]?.id);
  return id.success ? id.data : null;
}

/**
 * Crea la página de una cuenta. El slug pasa por `pageSlug` (formato y lista de
 * reservados) y la base de datos repite la comprobación de formato y unicidad.
 * Reservado y ocupado dan el mismo error: no revela cuál de los dos es.
 */
export async function createPage(
  db: D1Database,
  accountId: AccountId,
  rawSlug: string,
  now: number,
): Promise<PageId> {
  const slug = pageSlug.safeParse(rawSlug);
  if (!slug.success) throw new SlugUnavailableError('slug no disponible');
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
