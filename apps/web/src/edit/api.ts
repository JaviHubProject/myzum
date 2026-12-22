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
    const res = await get('/api/my/page', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'If-Match': `"${revision}"`,
        'X-Myzum-CSRF': user.csrf,
      },
      body: JSON.stringify(draft),
    });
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
    const res = await get('/api/my/cv', {
      method: file ? 'PUT' : 'DELETE',
      headers: { 'Content-Type': 'application/pdf', 'X-Myzum-CSRF': user.csrf },
      body: file,
    });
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
    const headers = { 'X-Myzum-CSRF': user.csrf };
    return (await get('/api/my/account', { method: 'DELETE', headers })).status === 204;
  } catch {
    return false;
  }
}
