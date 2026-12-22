# ADR 0014: Lista blanca de Host con 421 antes de cualquier ruta

- **Estado:** Aceptada
- **Fecha:** 2026-12-16

## Contexto

La CSP (ADR 0010) incluye `connect-src wss://<host>`, y ese host sale de la petición. Si
se tomara tal cual, un `Host` manipulado podría inyectar directivas en la CSP
(`evil.test; script-src *`), envenenar cachés o generar enlaces absolutos hacia otro
dominio. El Worker solo debe responder en los dominios que controlamos.

## Decisión

- `ALLOWED_HOSTS` (variable de Wrangler) lista los hosts permitidos, separados por comas,
  con puerto opcional. Las entradas que no son un nombre de host válido se descartan.
- El primer middleware compara el host de la URL ya analizada por el runtime (en
  minúsculas y sin el puerto por defecto) **exactamente** con la lista, sin comodines ni
  sufijos. Si no está, responde **421 Misdirected Request** con un cuerpo genérico
  (`{"error":"misdirected"}`), sin repetir el host recibido, antes de ejecutar ninguna ruta.
- Lista vacía o ausente: todo da 421 (fail closed).
- Defensa en profundidad: la CSP solo interpola hosts que cumplen la expresión de nombre
  de host, y lanza un error si no.
- El 421 también lleva todas las cabeceras de seguridad, con `connect-src 'self'` sin
  host y sin HSTS.

Excepción: `/assets/*`, archivos públicos que se sirven sin pasar por el Worker (ADR 0025).

## Alternativas consideradas

- **Usar `'self'` sin host en `connect-src`**: algunos navegadores no incluyen `wss:` del
  mismo origen en `'self'` (ADR 0010).
- **Escapar el host en vez de validarlo**: deja pasar dominios que no son nuestros.
- **Comodines (`*.example.com`)**: más cómodo, pero acepta subdominios que no controlamos.

## Consecuencias

- Cada dominio (local, producción, autoalojado) se declara de forma explícita; un
  despliegue sin `ALLOWED_HOSTS` no responde nada útil hasta configurarlo.
- Los tests cubren hosts ajenos, sufijos y prefijos parecidos, puertos distintos, una
  cabecera `Host` falsa, la lista vacía y entradas con intento de inyección.
