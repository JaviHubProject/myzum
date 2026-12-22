import type { PublicPage } from '@myzum/shared';

export type LoadResult =
  { ok: true; page: PublicPage } | { ok: false; reason: 'missing' | 'error' };

/** Slug de `/p/<slug>`, o null si la ruta no tiene esa forma. */
export function slugFromPath(pathname: string): string | null {
  return /^\/p\/([a-z0-9-]{3,32})$/.exec(pathname)?.[1] ?? null;
}

/**
 * Pide la página pública. El servidor ya filtró los campos y decidió el modo (ADR 0002 y
 * 0015): aquí no se valida otra vez ni se elige nada, solo se pinta como texto.
 */
export async function loadPage(slug: string, get: typeof fetch = fetch): Promise<LoadResult> {
  try {
    const res = await get(`/api/p/${slug}`, { headers: { Accept: 'application/json' } });
    if (res.status === 404) return { ok: false, reason: 'missing' };
    if (!res.ok) return { ok: false, reason: 'error' };
    return { ok: true, page: (await res.json()) as PublicPage };
  } catch {
    return { ok: false, reason: 'error' };
  }
}
