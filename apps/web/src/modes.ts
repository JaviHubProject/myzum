import type { ProjectShows, VisitorMode } from '@myzum/shared';

/**
 * Cómo se puede mirar un edificio: con eventos reales, que solo da un código (ADR 0035), en calma o
 * con actividad inventada.
 */
export type Look = 'live' | 'calm' | 'sim';

/** Cómo se entra en un edificio y qué más se puede elegir. En calma y simulado se puede siempre. */
export function looksFor(
  assigned: VisitorMode,
  hasCode: boolean,
  shows?: ProjectShows,
): { first: Look; all: Look[] } {
  const real = hasCode && (shows ?? 'real') === 'real';
  const all: Look[] = real ? ['live', 'calm', 'sim'] : ['calm', 'sim'];
  // Quien ha elegido enseñar lo real no quiere que en su lugar se vea algo inventado.
  const usual: Look = shows === 'real' ? 'calm' : assigned === 'sim' ? 'sim' : 'calm';
  return {
    first: real ? 'live' : shows === 'sim' ? 'sim' : shows === 'calm' ? 'calm' : usual,
    all,
  };
}

/** La misma para todos, o `null` si cada edificio está a lo suyo. */
export function shared(looks: Iterable<Look>): Look | null {
  const [first, ...rest] = new Set(looks);
  return first !== undefined && !rest.length ? first : null;
}
