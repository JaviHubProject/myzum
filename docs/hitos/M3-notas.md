# Notas de M3 (en curso)

Datos que se van recogiendo durante el hito para el resumen y la fila de
`docs/metricas.md` al cerrarlo (`/cerrar-hito M3`). Solo hechos con enlace; si falta un
dato, "sin dato".

## PRs

| PR  | Qué incluye                                                                              | Fusionado  |
| --- | ---------------------------------------------------------------------------------------- | ---------- |
| #21 | PR 1: esquemas de snapshot por modo, `mode` asignado por el servidor y ejemplo de config | 2026-12-17 |
| #22 | Arreglo de A* (fuera del plan, ver abajo)                                                | 2026-12-17 |

## Hallazgos

### Fallo de optimalidad en A\* (no de seguridad)

- **Quién lo detectó:** la CI local. El test de propiedades de `findPath`
  (`packages/engine/test/astar.test.ts`, fast-check, 300 ejecuciones) falló una vez al
  pasar `pnpm check` para el PR #21, que no tocaba `engine`. Es un fallo anterior a M3
  (de M1).
- **Reproducción:** semilla 570554992 de fast-check; aparecía en ~1 de cada 10.000
  rejillas, así que hacía fallar la CI de cualquier PR alrededor del 3 % de las veces.
  Contraejemplo reducido: rejilla 5×8, muros en (4,7), (4,4) y (1,1), de (4,6) a (0,1).
  Devolvía un camino de coste 3√2 + 3 ≈ 7,24; el óptimo es 4√2 + 1 ≈ 6,66.
- **Causa raíz:** el montículo de la lista abierta leía la prioridad en vivo de `f[]`.
  Al bajar el `f` de una celda que ya estaba dentro, su entrada cambiaba de clave sin
  reordenarse, el montículo perdía su invariante y `pop()` podía sacar una celda que no
  era la mínima. A* la cerraba con un `g` no óptimo y, como no reabre celdas cerradas, el
  error llegaba al camino. La heurística octil era correcta.
- **Arreglo** ([#22](https://github.com/JaviHubProject/myzum/pull/22)): cada entrada del
  montículo guarda la prioridad con la que se metió; la API de `findPath` no cambia.
- **Tests:** regresión fija con el contraejemplo, repetición de la ejecución de
  fast-check (semilla y `path`) y la propiedad sube de 300 a 5000 ejecuciones. Los tres
  fallaron antes del arreglo y pasan después; 200.000 ejecuciones de estrés sin fallos
  (test temporal, no incluido).
- **Lección:** un test de propiedades que falla "a veces" es un fallo real hasta que se
  demuestre lo contrario; se buscó el contraejemplo con muchas más ejecuciones en vez de
  relanzar la CI.

## Para la fila de métricas

| Dato                           | Valor hasta ahora                                   |
| ------------------------------ | --------------------------------------------------- |
| PRs                            | #21, #22                                            |
| Tests añadidos                 | +14 (228 → 242): #21 +12, #22 +2                    |
| Hallazgos de seguridad (quién) | 0                                                   |
| Otros hallazgos (quién)        | 1: fallo de A\*, test de propiedades en la CI local |
| Correcciones a agentes         | sin dato                                            |
| Paradas automáticas            | sin dato                                            |
| Coste aprox.                   | sin dato                                            |
| Sesiones                       | sin dato                                            |
