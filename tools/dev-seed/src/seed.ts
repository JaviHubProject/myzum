import { parsePageConfig } from '@myzum/shared';
import { parse, stringify } from 'yaml';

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

/** La config como `.myzum.yaml`, para guardar lo que se edita en la web. */
export const toYaml = (config: unknown): string => stringify(config, { lineWidth: 100 });

/** Hosts locales admitidos, comparados con el hostname ya analizado por `URL`. */
export const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'] as const;

/**
 * El token solo viaja al Worker local: http, host exacto de LOCAL_HOSTS (nada de sufijos
 * como localhost.evil.test) y sin credenciales en la URL.
 */
export function assertLocalUrl(base: string): URL {
  const url = new URL(base);
  const local = (LOCAL_HOSTS as readonly string[]).includes(url.hostname);
  if (url.protocol !== 'http:' || !local || url.username !== '' || url.password !== '') {
    throw new Error(
      'La siembra solo se envía a http://localhost, 127.0.0.1 o [::1], sin credenciales',
    );
  }
  return url;
}

/**
 * Envía una config al Worker local. El token va SOLO en la cabecera Authorization (nunca
 * en la URL ni en logs) y `redirect: 'error'` impide que un 307/308 reenvíe el cuerpo o
 * la cabecera a otro sitio. Devuelve null si no hay conexión o hubo una redirección.
 */
export async function sendSeed(
  base: URL,
  token: string,
  cfg: { slug: string; ownerLogin: string; json: string },
  fetchFn: typeof fetch = fetch,
): Promise<Response | null> {
  const url = new URL(`/__dev/seed/${encodeURIComponent(cfg.slug)}`, assertLocalUrl(base.href));
  try {
    return await fetchFn(url, {
      method: 'POST',
      redirect: 'error',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        'x-myzum-owner-login': cfg.ownerLogin,
      },
      body: cfg.json,
    });
  } catch {
    return null; // sin el error: su mensaje podría incluir la petición
  }
}
