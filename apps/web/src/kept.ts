import type { Draft } from './edit/draft.ts';

/**
 * Lo que se está editando y aún no se ha guardado, en este navegador (ADR 0040): recargar, cerrar o ir a
 * GitHub y volver no hace perder la ciudad. Se borra al guardar, al salir de la cuenta y a la semana.
 */
export const DRAFT_KEY = 'myzum-borrador';
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface Kept {
  login: string;
  /** La versión guardada sobre la que se editaba: si ha cambiado, esto ya no encaja. */
  revision: number;
  at: number;
  draft: Draft;
}

/** Falso si el navegador no deja guardar. */
export function keepDraft(login: string, revision: number, draft: Draft): boolean {
  try {
    const kept: Kept = { login, revision, at: Date.now(), draft };
    localStorage.setItem(DRAFT_KEY, JSON.stringify(kept));
    return true;
  } catch {
    return false;
  }
}

/** Lo que haya, si no ha caducado ni está roto. Si no vale, se borra. */
function read(): Kept | null {
  try {
    const kept = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as Partial<Kept> | null;
    if (!kept) return null;
    if (Date.now() - (kept.at ?? 0) < WEEK_MS && isWhole(kept.draft)) return kept as Kept;
  } catch {
    // Ilegible: como si no hubiera nada.
  }
  dropDraft();
  return null;
}

/** Lo justo para poder abrirlo: que valga entero lo dice el servidor al guardar. */
const isWhole = (draft: Partial<Draft> | undefined): boolean =>
  draft?.version === 1 &&
  typeof draft.page?.theme === 'object' &&
  typeof draft.visitors === 'object' &&
  Array.isArray(draft.projects) &&
  draft.projects.every((p: Partial<Draft['projects'][number]> | null) =>
    Boolean(p?.id && p.summary && Array.isArray(p.sources)),
  );

export function keptDraft(login: string, revision: number): Draft | null {
  const kept = read();
  if (kept?.login === login && kept.revision === revision) return kept.draft;
  dropDraft();
  return null;
}

/** Aunque no se vuelva a abrir el editor, a la semana no queda nada. */
export const purgeDraft = (): void => void read();

export function dropDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Sin permiso para guardar, tampoco hay nada que borrar.
  }
}
