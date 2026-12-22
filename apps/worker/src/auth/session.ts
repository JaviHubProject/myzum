import type { AccountId } from '@myzum/shared';
import { deleteSession, insertSession, sessionAccount } from '../db/sessions.ts';
import { randomToken, sameText, sha256Base64url, sha256Hex } from './tokens.ts';

/** Una semana, sin renovarse sola (T21). */
export const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
/** `__Host-`: solo por https, solo este host y sin que otro subdominio pueda ponerla. */
export const SESSION_COOKIE = '__Host-myzum-session';
export const TRIP_COOKIE = '__Host-myzum-trip';
const TOKEN = /^[\w-]{43}$/;
const HASH = /^[0-9a-f]{64}$/;

export interface Session {
  accountId: AccountId;
  githubUserId: number;
  login: string;
  /** Hay que devolverlo en cada petición que cambie algo (T19). */
  csrf: string;
}

/** Sale del token de sesión, así que no hay que guardarlo, y conocerlo no permite entrar. */
const csrfOf = (token: string) => sha256Base64url(`csrf:${token}`);

/**
 * Con qué se reconoce una sesión al volver de GitHub. La cookie es `Strict` y ese viaje lo
 * empieza otra web, así que el navegador no la envía: su hash viaja con el resto (ADR 0028).
 */
export const sessionMark = async (token: string | undefined): Promise<string> =>
  token && TOKEN.test(token) ? sha256Hex(token) : '';

/** Token nuevo en cada entrada: la sesión que hubiera antes en el navegador deja de valer. */
export async function openSession(
  db: D1Database,
  accountId: AccountId,
  before: string,
  now: number,
): Promise<string> {
  if (HASH.test(before)) await deleteSession(db, before);
  const token = randomToken();
  await insertSession(db, await sha256Hex(token), accountId, now, now + SESSION_MS);
  return token;
}

export async function readSession(
  db: D1Database,
  token: string | undefined,
  now: number,
): Promise<Session | null> {
  if (!token || !TOKEN.test(token)) return null;
  const row = await sessionAccount(db, await sha256Hex(token), now);
  return row && { ...row, csrf: await csrfOf(token) };
}

export async function closeSession(db: D1Database, token: string): Promise<void> {
  if (TOKEN.test(token)) await deleteSession(db, await sha256Hex(token));
}

/** La petición la ha hecho nuestra web: mismo origen y con el token que solo ella conoce. */
export async function isOurs(
  session: Session,
  origin: string | undefined,
  expected: string,
  csrf: string | undefined,
): Promise<boolean> {
  return origin === expected && csrf !== undefined && (await sameText(csrf, session.csrf));
}
