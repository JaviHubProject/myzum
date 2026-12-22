import { loadMe } from '../account.ts';
import type { User } from '../account.ts';
import type { Draft } from './draft.ts';

/** El PDF del CV que hay subido. */
export interface CvInfo {
  pages: number;
  /** Lleva dentro algo que parece un correo o un teléfono. */
  contacts: boolean;
}
export interface Loaded {
  revision: number;
  config: Draft | null;
  /** Falta si aquí no se puede subir un PDF; `null` si se puede y no hay ninguno. */
  cvFile?: CvInfo | null;
}
export interface Issue {
  path: string;
  code: string;
}
export type Saved =
  | { ok: true; revision: number }
  | {
      ok: false;
      why: 'invalid' | 'slug_unavailable' | 'stale' | 'signed_out' | 'error';
      issues: Issue[];
    };

const WHY = ['invalid', 'slug_unavailable', 'stale', 'signed_out'] as const;

/**
 * Pide algo que cambia datos. Si el editor de tu equipo se ha actualizado y ha vuelto a arrancar, su
 * token es otro: se vuelve a leer y se repite una vez, para no perder lo que se estaba editando.
 */
async function send(
  user: User,
  path: string,
  init: RequestInit & { headers?: Record<string, string> },
  get: typeof fetch,
): Promise<Response> {
  const once = () =>
    get(path, { ...init, headers: { ...init.headers, 'X-Myzum-CSRF': user.csrf } });
  const res = await once();
  if (res.status !== 403) return res;
  const again = (await loadMe(get))?.user;
  if (!again || again.login !== user.login || again.csrf === user.csrf) return res;
  user.csrf = again.csrf;
  return once();
}

/** Null si no se ha podido leer. */
export async function loadDraft(get: typeof fetch = fetch): Promise<Loaded | null> {
  try {
    const res = await get('/api/my/page', { headers: { Accept: 'application/json' } });
    return res.ok ? ((await res.json()) as Loaded) : null;
  } catch {
    return null;
  }
}

/** Guarda sobre la versión que se abrió: si alguien ha guardado entre medias, no la pisa. */
export async function saveDraft(
  user: User,
  revision: number,
  draft: Draft,
  get: typeof fetch = fetch,
): Promise<Saved> {
  try {
    const headers = { 'Content-Type': 'application/json', 'If-Match': `"${revision}"` };
    const init = { method: 'PUT', headers, body: JSON.stringify(draft) };
    const res = await send(user, '/api/my/page', init, get);
    const body = (await res.json()) as { revision?: number; error?: string; issues?: Issue[] };
    if (res.ok && body.revision !== undefined) return { ok: true, revision: body.revision };
    const why = WHY.find((w) => w === body.error) ?? 'error';
    return { ok: false, why, issues: body.issues ?? [] };
  } catch {
    return { ok: false, why: 'error', issues: [] };
  }
}

/** Sube el PDF, o lo quita con `null`. Devuelve el motivo si no se admite. */
export async function sendCv(
  user: User,
  file: Blob | null,
  get: typeof fetch = fetch,
): Promise<{ ok: true; cvFile: CvInfo | null } | { ok: false; why: string | null }> {
  try {
    const headers = { 'Content-Type': 'application/pdf' };
    const init = { method: file ? 'PUT' : 'DELETE', headers, body: file };
    const res = await send(user, '/api/my/cv', init, get);
    const body = (await res.json()) as { cvFile?: CvInfo | null; why?: string };
    return res.ok
      ? { ok: true, cvFile: body.cvFile ?? null }
      : { ok: false, why: body.why ?? null };
  } catch {
    return { ok: false, why: null };
  }
}

/** Borra la cuenta y todo lo suyo. */
export async function deleteAccount(user: User, get: typeof fetch = fetch): Promise<boolean> {
  try {
    return (await send(user, '/api/my/account', { method: 'DELETE' }, get)).status === 204;
  } catch {
    return false;
  }
}

/** Todo lo que se va a poder leer si se publica lo guardado. */
export interface Offer {
  /** Esta oferta, y ninguna otra, es la que se publica al aceptar. */
  id: string;
  /** Ya está en internet tal cual. */
  current: boolean;
  text: string[];
  contacts: boolean;
  /** Si lleva un PDF, y si se le puede leer el texto. */
  pdf: 'none' | 'read' | 'blind';
}

/** Null si no hay conexión; con `why`, si lo guardado no se puede publicar. */
export async function loadOffer(
  user: User,
  get: typeof fetch = fetch,
): Promise<Offer | { why: string } | null> {
  try {
    const res = await send(user, '/api/my/publish/offer', { method: 'POST' }, get);
    return res.ok || res.status === 400 ? ((await res.json()) as Offer | { why: string }) : null;
  } catch {
    return null;
  }
}

/** Cómo va la publicación, o null si ahora mismo no contesta. */
export async function publishState(
  get: typeof fetch = fetch,
): Promise<'idle' | 'working' | 'failed' | null> {
  try {
    const res = await get('/api/my/publish', { headers: { Accept: 'application/json' } });
    return res.ok ? ((await res.json()) as { state: 'idle' | 'working' | 'failed' }).state : null;
  } catch {
    return null;
  }
}

export async function publish(
  user: User,
  offer: Offer,
  get: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const init = { method: 'POST', headers: { 'If-Match': `"${offer.id}"` } };
    return (await send(user, '/api/my/publish', init, get)).status === 202;
  } catch {
    return false;
  }
}
