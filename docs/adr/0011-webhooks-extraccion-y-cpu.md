# ADR 0011: Webhooks: extraer la lista blanca antes de validar, dentro de 10 ms de CPU

- **Estado:** Aceptada (implementación y test de CPU en el MVP, M6)
- **Fecha:** 2026-12-16

## Contexto

El plan Workers Free da **10 ms de CPU por invocación**. Un `workflow_run` o
`check_suite` trae objetos `repository`, `sender` y `pull_requests` completos: decenas de
KB de los que usamos unos pocos campos. Validar el payload entero con zod recorre cada
objeto anidado, crea copias y gasta CPU en datos que vamos a tirar. Además, un esquema
permisivo sobre el payload entero dejaría pasar campos desconocidos hacia el modelo.

## Decisión

Por cada petición a `/webhooks/github`:

1. Rechazar con `413` los cuerpos de más de **512 KB** antes de leerlos enteros (sin
   `push`, ningún evento suscrito debería acercarse).
2. Verificar `X-Hub-Signature-256` con `crypto.subtle.verify` (HMAC-SHA256 nativo, tiempo
   constante) sobre los bytes crudos.
3. Rechazar los tipos de evento que no están suscritos antes de parsear.
4. `JSON.parse` nativo una sola vez. Un parser en streaming escrito en JS sería más lento
   que el nativo para estos tamaños.
5. Un **extractor por tipo de evento** copia solo las rutas de la lista blanca
   (`workflow_run.conclusion`, `workflow_run.head_sha`, …) a un objeto pequeño y plano,
   con comprobaciones de tipo baratas.
6. **zod valida solo ese objeto pequeño** y produce el `MyzumEvent`.
7. Responder `202` y delegar en el `PageDO`.

## Verificación

- Test (MVP, M6) que pasa los payloads más grandes de `fixtures/webhooks/` por el camino
  completo (firma, parseo, extracción, validación) y mide la CPU con `process.cpuUsage()`
  en Node. Presupuesto: **≤ 3 ms en el p95** de 50 repeticiones, dejando margen para el
  enrutado y la llamada al DO.
- En el entorno desplegado, `wrangler tail` muestra `cpuTime` por invocación para
  contrastar la medida de Node con la de workerd.
- Los fixtures incluyen un payload sintético inflado (muchos `pull_requests`) para cubrir
  el peor caso.

## Alternativas consideradas

- **`zod.parse` del payload completo con `.passthrough()`**: es más corto de escribir,
  pero cuesta más CPU y deja pasar datos no previstos.
- **Encolar y procesar después (Queues)**: Queues existe en el plan gratuito, pero con
  10.000 operaciones al día (unas 3 por mensaje, ~3.300 webhooks al día para toda la
  instancia). Además añade latencia al "en directo" y no evita el coste de verificar la
  firma y parsear en la primera invocación. Se reconsiderará si el volumen lo exige.

## Consecuencias

- El coste por webhook es casi constante y está acotado.
- El extractor es a la vez la lista blanca de minimización (ADR 0003).
- Si GitHub cambia la forma de un campo, el extractor lo detecta (tipo incorrecto → `422`
  registrado) en lugar de propagar basura.
