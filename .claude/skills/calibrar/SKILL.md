---
name: calibrar
description: Compara un modelo nuevo con el actual en una tarea real ya resuelta del proyecto y propone ajustar el modelo o el esfuerzo de cada puesto. Úsalo cuando salga un modelo nuevo o cuando el coste no cuadre.
disable-model-invocation: true
argument-hint: [modelo o puesto que se quiere probar]
---

Eres el Jefe. Ha salido un modelo nuevo o hay dudas sobre el coste. Decide con datos del proyecto, no con titulares: $ARGUMENTS

1. Elige **una** tarea ya cerrada de cada puesto que quieras probar, con resultado conocido: un PR con hallazgos documentados para el revisor, un PR pequeño para el desarrollador.
2. Repítela con la configuración actual y con la nueva, desde el mismo commit, en worktrees desechables y con el mismo encargo. No publiques nada.
3. Compara en una tabla: tokens, turnos, hallazgos encontrados de los que ya se conocían, falsos positivos y si la comprobación completa pasa.
4. Prueba también el modelo nuevo **un nivel de esfuerzo por debajo**: si llega al mismo resultado, ahí está el ahorro.
5. Decide por puesto. Con una sola tarea el resultado es una pista, no una prueba: dilo.
6. Repasa las reglas de CLAUDE.md y de los puestos: ¿alguna existía solo para corregir un defecto del modelo anterior? Propón quitarla.
7. Anota la fila en "Calibraciones" de `docs/metricas.md` y propón los cambios en un PR.

En Myzum hay dos tareas de referencia con resultado conocido: el diff del PR #23 para el `revisor-seguridad` (hallazgos en `docs/hitos/adopcion-TIAG-notas.md`) y el fallo de A\* del PR #22 para `desarrollador` y `qa` (`docs/hitos/M3-notas.md`).
