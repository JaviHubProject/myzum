# ADR 0006: Tiempo real con WebSockets y la Hibernation API

- **Estado:** Aceptada
- **Fecha:** 2026-12-16
- **Ajustada por:** ADR 0035 (el código abre la conexión, sin ticket HMAC)

## Contexto

Los visitantes deben ver los eventos en directo, y la recepción necesita además enviar
emotes del cliente al servidor. El plan gratuito de Durable Objects limita las peticiones
y los GB-s de duración diarios. Un DO que mantiene conexiones abiertas sin hibernar
consume duración todo el tiempo.

## Decisión

- WebSockets aceptados con `ctx.acceptWebSocket()` (Hibernation API). Mientras no hay
  mensajes, el DO puede salir de memoria sin cerrar las conexiones.
- El estado de cada socket (modo, id de visitante, nombre mostrado, enlace usado) va en
  `serializeAttachment`, así sobrevive a la hibernación.
- La conexión se abre con un ticket HMAC de 60 s ligado a `{pageId, modo, linkId}`, porque
  el navegador no permite cabeceras propias en un WebSocket.
- Rate limiting por socket con token bucket para los mensajes del cliente, y un número
  máximo de sockets por página.

## Alternativas consideradas

- **Server-Sent Events**: más simple y solo de servidor a cliente, pero una respuesta en
  streaming mantiene el DO despierto (sin hibernación) y la recepción necesitaría un canal
  aparte para los emotes.
- **Polling**: es lo más barato con pocos visitantes, pero no es tiempo real. Se mantiene
  como **modo degradado** cuando la página se acerca a los límites del plan
  (`/api/p/:slug/snapshot` con caché de 60 s).

## Consecuencias

- Los visitantes inactivos no gastan duración.
- Los mensajes entrantes de WebSocket cuentan como peticiones del DO (20 mensajes = 1
  petición), así que los emotes tienen límite de frecuencia.
- El cliente implementa reconexión con backoff y salta a polling si el servidor lo indica.
