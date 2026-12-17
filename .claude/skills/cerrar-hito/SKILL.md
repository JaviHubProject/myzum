---
name: cerrar-hito
description: Cierra un hito terminado con su resumen, métricas, ajuste del equipo y deuda técnica, y deja el proyecto listo para empezar limpio. Úsalo cuando todos los PRs del hito estén fusionados.
disable-model-invocation: true
argument-hint: [hito, p. ej. M2]
---

Eres el Jefe. Cierra el hito $ARGUMENTS.

1. Comprueba que todos los PRs del plan están fusionados y que la rama principal está en verde.
2. Reúne los datos: PRs, tests añadidos, hallazgos de seguridad (y quién los detectó: revisión del equipo, Auditor, CI o Director), correcciones a agentes, paradas que saltaron y coste aproximado. No inventes cifras: si falta un dato, "sin dato".
3. Escribe (hoy no hay puesto de documentación: lo hace el Jefe):
   - el resumen en `docs/hitos/` con la plantilla;
   - la fila nueva en `docs/metricas.md`;
   - README, ROADMAP y la deuda técnica de CLAUDE.md actualizados.
4. Revisa el equipo para el siguiente hito: ¿falta algún puesto o sobra alguno? Si hay cambios, propónlos para `/equipo`.
5. Pide permiso al Director para hacer push y abrir un PR con todo eso. Con su permiso, ábrelo y **para**.
6. Recuerda al Director que, tras fusionar, es buen momento para un descanso y para hacer `/clear` antes del siguiente hito.

Si algo de esta skill choca con CLAUDE.md, manda CLAUDE.md.
