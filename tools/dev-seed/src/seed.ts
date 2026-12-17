import { parsePageConfig } from '@myzum/shared';
import { parse } from 'yaml';

/** Lee `CLAVE=valor` de un `.dev.vars` (comentarios y comillas opcionales). */
export function parseDevVars(text: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m?.[1] || line.trimStart().startsWith('#')) continue;
    vars[m[1]] = (m[2] ?? '').replace(/^(['"])(.*)\1$/, '$2');
  }
  return vars;
}

export type LoadedConfig =
  { ok: true; slug: string; ownerLogin: string; json: string } | { ok: false; issues: string[] };

/**
 * YAML → objeto → `parsePageConfig`. Solo si es válido se prepara el JSON a enviar (el
 * original, no el que tiene valores por defecto: el Worker vuelve a validarlo).
 */
export function loadConfig(yamlText: string): LoadedConfig {
  let raw: unknown;
  try {
    // Esquema core de YAML 1.2, sin etiquetas propias ni merge keys.
    raw = parse(yamlText, { schema: 'core', merge: false, maxAliasCount: 50 });
  } catch (err) {
    return { ok: false, issues: [`YAML inválido: ${(err as Error).name}`] };
  }
  const result = parsePageConfig(raw);
  if (!result.success) {
    return {
      ok: false,
      issues: result.error.issues.map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`),
    };
  }
  return {
    ok: true,
    slug: result.data.page.slug,
    ownerLogin: result.data.page.ownerLogin,
    json: JSON.stringify(raw),
  };
}

/** El token solo viaja al Worker local: nunca a otro host. */
export function assertLocalUrl(base: string): URL {
  const url = new URL(base);
  if (url.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('La siembra solo se envía a http://localhost o http://127.0.0.1');
  }
  return url;
}
