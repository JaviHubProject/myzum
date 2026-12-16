import {
  ConfigVersionError,
  CURRENT_CONFIG_VERSION,
  migrateConfig,
  pageConfig,
} from '@myzum/shared';
import type { PageConfig } from '@myzum/shared';

/** Tope de una config, en BYTES UTF-8 (no en caracteres: un emoji ocupa 4). */
export const MAX_CONFIG_BYTES = 256 * 1024;
export const MAX_ISSUES = 20;
export const MAX_PATH_SEGMENT = 64;

/** Claves que podrían contaminar prototipos si algún código hiciera un merge ingenuo. */
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export interface ConfigIssue {
  /** Ruta con segmentos truncados: las claves también vienen del cliente. */
  path: string;
  code: string;
}

export type ConfigInputError =
  'too_large' | 'invalid_json' | 'forbidden_key' | 'unsupported_version' | 'invalid';

export type ConfigInputResult =
  { ok: true; config: PageConfig } | { ok: false; error: ConfigInputError; issues?: ConfigIssue[] };

export const byteLength = (raw: string): number => new TextEncoder().encode(raw).byteLength;

/** Solo ruta (truncada) y código de cada error, máximo 20: nunca valores ni mensajes. */
export function toIssues(
  issues: readonly { path: readonly PropertyKey[]; code: string }[],
): ConfigIssue[] {
  return issues.slice(0, MAX_ISSUES).map((issue) => ({
    path: issue.path
      .map((seg) =>
        typeof seg === 'number' ? String(seg) : String(seg).slice(0, MAX_PATH_SEGMENT),
      )
      .join('.'),
    code: issue.code,
  }));
}

/** Un único JSON.parse; el reviver detecta claves peligrosas en cualquier nivel. */
function parseJson(raw: string): { ok: true; value: unknown } | { ok: false; forbidden: boolean } {
  let forbidden = false;
  try {
    const value: unknown = JSON.parse(raw, (key, val: unknown) => {
      if (FORBIDDEN_KEYS.has(key)) forbidden = true;
      return val;
    });
    return forbidden ? { ok: false, forbidden: true } : { ok: true, value };
  } catch {
    return { ok: false, forbidden: false };
  }
}

/**
 * Valida una config recibida como texto: tamaño en bytes, JSON, claves prohibidas,
 * migración a la versión actual (rechaza versiones futuras) y esquema estricto.
 */
export function parseConfigInput(raw: unknown): ConfigInputResult {
  if (typeof raw !== 'string') return { ok: false, error: 'invalid' };
  if (byteLength(raw) > MAX_CONFIG_BYTES) return { ok: false, error: 'too_large' };
  const json = parseJson(raw);
  if (!json.ok) return { ok: false, error: json.forbidden ? 'forbidden_key' : 'invalid_json' };
  return validateConfig(json.value);
}

/** Migra y revalida un objeto ya parseado (al escribir y al leer de SQLite). */
export function validateConfig(value: unknown): ConfigInputResult {
  let migrated: Record<string, unknown>;
  try {
    migrated = migrateConfig(value);
  } catch (err) {
    if (!(err instanceof ConfigVersionError)) throw err;
    const version = (value as { version?: unknown } | null)?.version;
    const future = Number.isInteger(version) && (version as number) > CURRENT_CONFIG_VERSION;
    return { ok: false, error: future ? 'unsupported_version' : 'invalid' };
  }
  const parsed = pageConfig.safeParse(migrated);
  if (!parsed.success)
    return { ok: false, error: 'invalid', issues: toIssues(parsed.error.issues) };
  return { ok: true, config: parsed.data };
}
