# ADR 0005: El simulador se ejecuta solo en el navegador

- **Estado:** Aceptada
- **Fecha:** 2026-12-16

## Contexto

En el modo simulación no puede salir del servidor **ningún** dato real, ni por el
contenido ni por el ritmo de los mensajes. Si el servidor generara los eventos simulados,
cualquier acoplamiento (procesarlos en el mismo bucle que los webhooks, reutilizar
temporizadores, latencias distintas cuando el DO está ocupado) podría revelar cuándo hay
actividad real: un side channel de temporización.

## Decisión

- `packages/simulator` corre **en el cliente**. Su semilla se obtiene de
  `crypto.getRandomValues` en cada carga, y los tiempos entre eventos salen de una
  distribución exponencial que no depende de nada externo.
- En modo simulación el servidor entrega solo la **configuración** de la página (salas,
  agentes, presets, textos), sin `project_state`, sin recuentos y sin marcas de tiempo
  de actividad.
- Los sockets en modo simulación no reciben **ningún** frame derivado de `ingest()`. Si la
  recepción está activa, solo reciben los de presencia.
- Una regla de ESLint impide que `apps/worker` importe `@myzum/simulator`.

## Alternativas consideradas

- **Simulador en el servidor**: centraliza la lógica, pero abre el side channel descrito y
  consume CPU del plan gratuito por cada visitante.

## Consecuencias

- La ausencia de side channels es por construcción: el servidor no participa.
- El servidor no gasta CPU en simular.
- Tests (MVP, M3): un socket de simulación recibe 0 frames durante un `ingest`, y la
  respuesta de configuración en simulación es idéntica con o sin eventos reales recientes.
- Riesgo residual: si la recepción está activa en simulación, la latencia de los frames
  de presencia podría variar en milisegundos cuando el DO procesa un webhook. Se considera
  despreciable y se documenta en THREAT_MODEL. El dueño puede desactivar la recepción en
  simulación.
