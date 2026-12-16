# ADR 0002: Redacción por modo en el servidor, con proyecciones de lista blanca

- **Estado:** Aceptada
- **Fecha:** 2026-12-16

## Contexto

Cada enlace tiene un modo: **completo**, **seguro** o **simulación**. En los modos seguro y
simulación hay campos que no pueden llegar al navegador: alertas y recuentos de seguridad,
mensajes de commit, ramas, autores, nombres de repos privados, marcas de tiempo exactas.
Ocultarlos en el cliente no vale: cualquiera puede abrir las herramientas de desarrollo y
leer la respuesta.

## Decisión

- La redacción se hace **siempre en el servidor** (en el `PageDO`), antes de serializar
  cada respuesta HTTP o mensaje WebSocket.
- Cada modo tiene una función `project(evento, modo, visibilidad)` que **construye un
  objeto nuevo copiando solo los campos permitidos** (lista blanca). Nunca se clona el
  evento para borrar campos (lista negra).
- La salida se valida con el **esquema zod estricto** del modo (`.strict()`). Si la
  validación falla, el mensaje no se envía y se registra el error.
- El modo lo fija el servidor al crear la conexión (ticket firmado, adjunto al socket). El
  cliente no puede elegirlo ni cambiarlo.
- Modo seguro: los eventos de seguridad se eliminan enteros; el resto pasa a acciones
  genéricas (`building`, `deploying`, `reviewing`) con su resultado ok/fallo; las marcas
  de tiempo se redondean a la hora y la entrega se agrupa en ventanas con jitter de
  30 a 120 s, porque la hora de llegada también revela la hora real.

## Alternativas consideradas

- **Lista negra** (borrar los campos prohibidos): cualquier campo nuevo que añada GitHub o
  un conector se filtraría por defecto.
- **Filtrar en el cliente**: los datos ya habrían salido del servidor.

## Consecuencias

- Un campo nuevo no llega a ningún visitante hasta que alguien lo añade conscientemente a
  una proyección. El fallo por defecto es "no se muestra", no "se filtra".
- **Tests de canarios** (MVP, M3): fast-check genera eventos con cadenas únicas en todos
  los campos y se comprueba que ninguna aparece en respuestas ni en frames WS de los modos
  seguro y simulación.
- Riesgo residual documentado en THREAT_MODEL: en modo seguro, el ritmo agregado de eventos
  sigue revelando "hay actividad hoy". Las ventanas con jitter lo atenúan, no lo eliminan.
