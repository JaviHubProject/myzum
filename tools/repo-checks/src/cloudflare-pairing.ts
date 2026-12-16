/**
 * `wrangler` fija una versión exacta de `@cloudflare/workers-types`; si el Worker usa
 * otra, los tipos no describen el runtime con el que se prueba y se despliega.
 * Dependabot ignora workers-types: se sube siempre a la vez que wrangler (CLAUDE.md).
 */
export interface PackageJson {
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

export const TYPES_PKG = '@cloudflare/workers-types';

/** Devuelve un mensaje de error, o null si la pareja coincide. */
export function checkWorkersTypesPairing(
  worker: PackageJson,
  wrangler: PackageJson,
): string | null {
  const used = worker.devDependencies?.[TYPES_PKG] ?? worker.dependencies?.[TYPES_PKG];
  const pinned = wrangler.dependencies?.[TYPES_PKG];
  if (!used) return `apps/worker no declara ${TYPES_PKG}`;
  if (!pinned) return `wrangler ${wrangler.version ?? '?'} no fija ${TYPES_PKG}`;
  if (used !== pinned) {
    return (
      `${TYPES_PKG} ${used} no coincide con el ${pinned} que fija wrangler ` +
      `${wrangler.version ?? '?'}: súbelos juntos (CLAUDE.md, deuda técnica).`
    );
  }
  return null;
}
