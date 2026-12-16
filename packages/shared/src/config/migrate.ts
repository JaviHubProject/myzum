import type { z } from 'zod';
import { pageConfigV1 } from './v1.ts';
import type { PageConfigV1 } from './v1.ts';

/** Versión actual del esquema de configuración. Subirla exige añadir una migración. */
export const CURRENT_CONFIG_VERSION = 1;
export const pageConfig = pageConfigV1;
export type PageConfig = PageConfigV1;

/** Migración de la versión N a la N+1. Recibe datos sin validar y devuelve datos sin validar. */
export type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;

/**
 * Registro de migraciones: `MIGRATIONS[n]` convierte la versión n en la n+1.
 * Vacío mientras solo exista la v1. Ejemplo para la v2:
 *   MIGRATIONS[1] = (raw) => ({ ...raw, version: 2, nuevoCampo: valorPorDefecto });
 */
export const MIGRATIONS: Readonly<Record<number, Migration>> = {};

export class ConfigVersionError extends Error {}

/**
 * Lleva una configuración (p. ej. importada o guardada con una versión anterior) a la
 * versión actual aplicando las migraciones en orden. No valida: eso lo hace el esquema.
 */
export function migrateConfig(
  raw: unknown,
  migrations: Readonly<Record<number, Migration>> = MIGRATIONS,
  target = CURRENT_CONFIG_VERSION,
): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new ConfigVersionError('la configuración debe ser un objeto');
  }
  let data = raw as Record<string, unknown>;
  const version = data['version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new ConfigVersionError('falta "version" o no es un entero ≥ 1');
  }
  if (version > target) {
    throw new ConfigVersionError(`versión ${version} más nueva que la soportada (${target})`);
  }
  for (let v = version; v < target; v++) {
    const step = migrations[v];
    if (!step) throw new ConfigVersionError(`falta la migración de v${v} a v${v + 1}`);
    data = step(data);
    if (data['version'] !== v + 1) {
      throw new ConfigVersionError(`la migración de v${v} no dejó version = ${v + 1}`);
    }
  }
  return data;
}

/** Migra y valida. Devuelve el resultado de zod para que el llamante decida cómo informar. */
export function parsePageConfig(raw: unknown): z.ZodSafeParseResult<PageConfig> {
  return pageConfig.safeParse(migrateConfig(raw));
}
