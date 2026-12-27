# ADR 0035: Los eventos reales, solo con un código que da el dueño

- **Estado:** Aceptada
- **Fecha:** 2026-12-27
- **Concreta:** ADR 0004 (token en el fragmento), 0005 (simulación) y 0006 (WebSockets)

## Contexto

La idea del Director: cada uno prepara su ciudad y pasa la dirección a quien quiera, pero para ver
**eventos reales en directo** hace falta un código que da él. Hasta ahora el modo por defecto de la
página podía ser "completo" o "seguro", y entonces cualquiera habría visto datos reales.

El ADR 0006 preveía además cambiar el token por un ticket HMAC de 60 segundos para abrir el
WebSocket, porque el navegador no deja ponerle cabeceras. Eso pide guardar otro secreto.

## Decisión

1. **Sin código no sale ni un dato real.** El modo de la página solo decide si se ve animada con cosas
   inventadas o en calma. La respuesta pública es idéntica haya o no actividad, y haya o no códigos.
2. **El modo va en el código**: completo o seguro. Lo decide el servidor al buscarlo, nunca el
   navegador. No se puede estar conectado en simulación, así que a ella le llegan 0 mensajes.
3. **256 bits** en base64url. La página guarda el SHA-256, una etiqueta para reconocerlo y la
   caducidad: 1, 7, 30 o 90 días. El código solo se ve al crearlo.
4. Se comparte como enlace, `/p/<slug>#k=<código>`, o suelto. La web lo quita de la barra de
   direcciones al leerlo.
5. **El código abre el WebSocket directamente**, como segundo valor de `Sec-WebSocket-Protocol`. Es una
   cabecera: ni aparece en la dirección ni en `Referer`. Un ticket no protegería más, porque el código
   ya se envía a la misma dirección y por el mismo canal, y habría un secreto más que robar.
6. **El Worker manda al Durable Object solo el SHA-256**, en una petición nueva: ni cookies, ni
   dirección, ni nada que describa a quien mira (regla 9).
7. **Los códigos viven en el Durable Object de su página**, no en D1. Anular el de otro es imposible
   por construcción (T2), y anular uno propio cierra en el momento las conexiones abiertas con él.
8. Una conexión recuerda hasta cuándo vale: caducada, no recibe nada más. No se cierra al llegar un
   evento, porque ese cierre diría que acaba de pasar algo. Si al dueño se le retira la invitación,
   sus códigos dejan de valer.
9. **El modo seguro llega con retraso**, entre 1 y 5 minutos al azar, y todo junto (T10).
10. Quien mira solo puede mandar un latido, que se contesta sin despertar a la página. Hasta 60
    conexiones por página y 20 por código; si no cabe, la web pregunta cada minuto.

Un código mal escrito, caducado, anulado o de otra página da la misma respuesta.

## Alternativas consideradas

- **Códigos cortos para teclear:** cómodos, pero habría que frenar los intentos contando por IP, y la
  regla es no mirarla. Con un enlace no hace falta teclear nada.
- **El código en la dirección (`?k=`):** acaba en historiales y registros (ADR 0004).
- **Pedir a los invitados que entren con GitHub:** más control, pero deja fuera a quien no tiene cuenta,
  que en una candidatura es lo normal.

## Consecuencias

- Quien recibe un código puede pasarlo. Es inherente a los enlaces: por eso caduca, tiene nombre y se
  anula con un clic.
- Una página que tenía el modo "completo" por defecto se ve ahora en calma, como hasta hoy: aún no
  había eventos reales.
