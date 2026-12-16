/**
 * Validación del Host (ADR 0014). El host de la petición acaba dentro de la CSP
 * (`connect-src wss://<host>`), así que solo se aceptan hosts de una lista blanca
 * configurada. Todo lo demás recibe un 421 antes de llegar a ninguna ruta.
 */

/** Nombre de host con puerto opcional, en minúsculas: nada que pueda romper una cabecera. */
const HOST_RE = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?(?::[0-9]{1,5})?$/;

export function isSafeHost(host: string): boolean {
  return HOST_RE.test(host);
}

/**
 * Lee la lista blanca de `ALLOWED_HOSTS` ("a.example,localhost:8787"). Las entradas que
 * no son hosts válidos se descartan. Una lista vacía deja el Worker cerrado (fail closed).
 */
export function parseAllowedHosts(raw: string | undefined): ReadonlySet<string> {
  return new Set(
    (raw ?? '')
      .split(',')
      .map((h) => h.trim().toLowerCase())
      .filter(isSafeHost),
  );
}

/**
 * Devuelve el host de la petición si está permitido, o `null`. Se toma de la URL ya
 * analizada por el runtime (que normaliza mayúsculas y puertos por defecto) y se compara
 * exactamente con la lista: sin comodines ni sufijos.
 */
export function allowedHostOf(url: URL, allowed: ReadonlySet<string>): string | null {
  const host = url.host.toLowerCase();
  return isSafeHost(host) && allowed.has(host) ? host : null;
}
