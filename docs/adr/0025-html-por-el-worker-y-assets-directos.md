# ADR 0025: el HTML sale del Worker y `/assets/*` se sirve directo

- **Estado:** Propuesta. Se acepta al fusionar el PR 1 de M4a
- **Fecha:** 2026-12-22
- **Hito:** M4a

## Contexto

Cloudflare puede servir los archivos de la web sin ejecutar el Worker: es gratis e
ilimitado, y así lo contaba `docs/limites-plan-gratuito.md` para todo lo estático. Pero la
CSP del ADR 0010 lleva dentro el host de la petición (`connect-src wss://<host>`), y ese host
tiene que pasar antes por la lista blanca del ADR 0014. Un archivo de cabeceras fijo no
puede hacer ninguna de las dos cosas.

## Decisión

- **Todo pasa primero por el Worker, salvo `/assets/*`** (`run_worker_first`).
- `GET /p/:slug` devuelve siempre **el mismo HTML**, exista o no la página. No lleva ningún
  dato ni consulta D1, así que no puede revelar qué slugs existen. Los datos los pide el
  navegador a `/api/p/:slug`, que conserva su 404 genérico (ADR 0015).
- El Worker construye una respuesta nueva y del archivo solo copia el cuerpo: ninguna
  cabecera de los estáticos llega al HTML.
- `/assets/*` son archivos públicos, iguales para todos y sin datos de nadie. Llevan sus
  cabeceras en `apps/web/public/_headers`, con `default-src 'none'` por si alguien abre uno
  como documento.
- Los archivos con hash en el nombre van en `/assets/app/` y se guardan un día, no para
  siempre: Cloudflare pone las mismas cabeceras en los 404, y un navegador recordaría durante
  un año que falta un archivo. El HTML se revalida en cada visita (`no-cache`).

## Alternativas consideradas

- **Servir también el HTML directo, con la CSP en `_headers`:** no gasta peticiones, pero la
  CSP pierde el `wss://<host>` explícito, deja de aplicarse la lista blanca de Host al HTML y
  hay dos sitios donde mantener la misma política.
- **Pasar también `/assets/*` por el Worker:** una sola política para todo, pero cada visita
  gastaría entre cinco y diez peticiones en vez de dos.
- **Responder 404 en el HTML si el slug no existe:** más correcto para buscadores, a cambio
  de una consulta a D1 por visita y otra ruta que vigilar para no revelar nada.

## Consecuencias

- Cada visita cuesta dos peticiones del Worker. El tope gratuito queda en unas 50.000
  visitas al día.
- **Si se agota la cuota diaria, las visitas nuevas no cargan** hasta las 00:00 UTC. Antes
  se contaba con que la web cargase igual, aunque sin datos. Ese error lo genera Cloudflare,
  sin nuestra CSP y sin datos de Myzum.
- `/assets/*` responde en cualquier host que apunte al Worker, aunque no esté en la lista
  blanca. Son los mismos archivos que hay en el repositorio. Es una excepción a los ADR 0010
  ("todas las respuestas") y 0014.
- Una página que no existe responde 200 con el HTML y es el navegador quien dice que no hay
  nada.

## Cómo se comprueba

- `apps/worker/test/shell.test.ts`: CSP completa, respuesta idéntica exista o no la página,
  sin tocar D1 ni Durable Objects, y sin cabeceras heredadas.
- `apps/web/test/build.test.ts`: fuera de `/assets/` solo hay `index.html` y `_headers`; con sus
  cabeceras; sin código en línea, sin sumideros de HTML y sin peticiones a otros dominios.
