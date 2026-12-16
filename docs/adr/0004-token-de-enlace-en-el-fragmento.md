# ADR 0004: Tokens de enlaces compartidos en el fragmento de la URL, guardados como hash

- **Estado:** Aceptada
- **Fecha:** 2026-12-16

## Contexto

El dueño puede crear enlaces adicionales, cada uno con su modo, caducidad y revocación.
Si el token va en la ruta o en la query (`?k=…`), acaba en logs de servidor, historiales
de proxies, analíticas y la cabecera `Referer` de cualquier recurso externo. Y si se guarda
en claro, un volcado de D1 entrega todos los enlaces.

## Decisión

- El enlace tiene la forma `https://host/slug#k=<token>`. El **fragmento nunca se envía
  al servidor** ni aparece en `Referer`.
- El cliente lee el fragmento y lo cambia por un ticket de conexión con un `POST` (cuerpo
  JSON, no URL). Después borra el fragmento de la barra de direcciones con
  `history.replaceState`.
- Los tokens tienen **256 bits** de `crypto.getRandomValues` en base64url. En D1 se guarda
  solo su **SHA-256**, junto con modo, caducidad y fecha de revocación.
- `Referrer-Policy: no-referrer` en todas las respuestas.

## Alternativas consideradas

- **Token en la query**: es más simple, pero se filtra por logs y `Referer`.
- **bcrypt o Argon2 para el hash**: no aportan nada con 256 bits de entropía, porque la
  fuerza bruta ya es inviable. Además consumirían una parte grande de los 10 ms de CPU
  del plan gratuito.

## Consecuencias

- Revocar es inmediato: el siguiente intercambio de ticket falla y el DO cierra los
  sockets abiertos con ese enlace.
- Un enlace copiado sigue funcionando hasta que caduca o se revoca. Es inherente a los
  enlaces, y por eso la caducidad es obligatoria y visible para el dueño.
