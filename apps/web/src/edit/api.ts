import { loadMe } from '../account.ts';
import type {
  CrewAi,
  CrewKey,
  CvSheet,
  Invite,
  NewInvite,
  OwnedRepo,
  RepoCard,
  RepoDetails,
  WaitingPlan,
} from '@myzum/shared';
import type { User } from '../account.ts';
import type { Draft } from './draft.ts';

/** El PDF del CV que hay subido. */
export interface CvInfo {
  pages: number;
  /** Lleva dentro algo que parece un correo o un teléfono. Solo lo dice el editor de tu equipo. */
  contacts?: boolean;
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

/** Sube las hojas del CV, ya convertidas en imágenes y texto (ADR 0036). Null si no se admite. */
export async function sendSheets(
  user: User,
  sheets: readonly CvSheet[],
  images: readonly Blob[],
  get: typeof fetch = fetch,
): Promise<CvInfo | null> {
  try {
    const body = new FormData();
    body.set('sheets', JSON.stringify(sheets));
    images.forEach((image, i) => body.set(`page-${i + 1}`, image));
    const res = await send(user, '/api/my/cv', { method: 'PUT', body }, get);
    return res.ok ? ((await res.json()) as { cvFile: CvInfo }).cvFile : null;
  } catch {
    return null;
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

/** Los repos que se pueden conectar y dónde se añaden más. */
export interface Repos {
  repos: OwnedRepo[];
  /** `null` si esta instancia no tiene GitHub App. */
  install: string | null;
  /** Id de GitHub de quien instala, para abrir directamente su cuenta. */
  target: number;
}

/** Null si no se ha podido saber. */
export async function loadRepos(get: typeof fetch = fetch): Promise<Repos | null> {
  try {
    const res = await get('/api/my/repos', { headers: { Accept: 'application/json' } });
    return res.ok ? ((await res.json()) as Repos) : null;
  } catch {
    return null;
  }
}

/** Sus repos públicos. Null si GitHub no contesta. */
export async function loadProjects(get: typeof fetch = fetch): Promise<RepoCard[] | null> {
  try {
    const res = await get('/api/my/projects', { headers: { Accept: 'application/json' } });
    return res.ok ? ((await res.json()) as { projects: RepoCard[] }).projects : null;
  } catch {
    return null;
  }
}

/** Lo que hace falta para construir uno. `gone` si ya no es público; null si no se ha podido saber. */
export async function loadProject(
  id: number,
  get: typeof fetch = fetch,
): Promise<RepoDetails | 'gone' | null> {
  try {
    const res = await get(`/api/my/projects/${id}`, { headers: { Accept: 'application/json' } });
    if (res.status === 404) return 'gone';
    return res.ok ? ((await res.json()) as RepoDetails) : null;
  } catch {
    return null;
  }
}

export async function loadInvites(get: typeof fetch = fetch): Promise<Invite[] | null> {
  try {
    const res = await get('/api/my/invites', { headers: { Accept: 'application/json' } });
    return res.ok ? ((await res.json()) as { invites: Invite[] }).invites : null;
  } catch {
    return null;
  }
}

/** Los equipos de agentes conectados y lo que han propuesto (ADR 0045, 0052). */
export interface Crew {
  keys: CrewKey[];
  plans: WaitingPlan[];
}
export async function loadCrew(get: typeof fetch = fetch): Promise<Crew | null> {
  try {
    const res = await get('/api/my/crew', { headers: { Accept: 'application/json' } });
    return res.ok ? ((await res.json()) as Crew) : null;
  } catch {
    return null;
  }
}

/** Un código para conectar la IA de un edificio. Vale una vez y quince minutos. */
export async function newCrewCode(
  user: User,
  what: { projectId: string; ai: CrewAi },
  get: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const headers = { 'Content-Type': 'application/json' };
    const init = { method: 'POST', headers, body: JSON.stringify(what) };
    const res = await send(user, '/api/my/crew/codes', init, get);
    return res.ok ? ((await res.json()) as { code: string }).code : null;
  } catch {
    return null;
  }
}

/** Su propuesta ya está en el borrador: no hace falta guardarla más. */
export async function dropPlan(user: User, projectId: string, get = fetch): Promise<void> {
  const init = { method: 'DELETE' };
  await send(user, `/api/my/crew/plans/${projectId}`, init, get).catch(() => undefined);
}

export async function dropCrewKey(
  user: User,
  id: string,
  get: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const { status } = await send(user, `/api/my/crew/${id}`, { method: 'DELETE' }, get);
    return status === 204 || status === 404;
  } catch {
    return false;
  }
}

/** Una invitación recién hecha: es la única vez que se ve su código. */
export interface Made {
  invite: Invite;
  code: string;
}

export async function createInvite(
  user: User,
  what: NewInvite,
  get: typeof fetch = fetch,
): Promise<Made | 'too_many' | null> {
  try {
    const headers = { 'Content-Type': 'application/json' };
    const init = { method: 'POST', headers, body: JSON.stringify(what) };
    const res = await send(user, '/api/my/invites', init, get);
    if (res.status === 409) return 'too_many';
    return res.ok ? ((await res.json()) as Made) : null;
  } catch {
    return null;
  }
}

/** También vale si ya no existía. */
export async function removeInvite(
  user: User,
  id: string,
  get: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const { status } = await send(user, `/api/my/invites/${id}`, { method: 'DELETE' }, get);
    return status === 204 || status === 404;
  } catch {
    return false;
  }
}
