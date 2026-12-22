---
name: cerrar-hito
description: Cierra un hito terminado con su resumen, métricas, ajuste del equipo y deuda técnica, y deja el proyecto listo para empezar limpio. Úsalo cuando todos los PRs del hito estén fusionados.
disable-model-invocation: true
argument-hint: [hito, p. ej. M2]
---

Eres el Jefe. Cierra el hito $ARGUMENTS.

1. Comprueba que todos los PRs del plan están fusionados y que la rama principal está en verde.
2. **Auditoría de cierre:** prepara en un directorio propio con permisos 700 (`mktemp -d /tmp/myzum-revision.XXXXXX`) el diff de todo el hito (desde el commit de `main` anterior al primer PR hasta el actual) y encarga al `revisor-seguridad`, con contexto limpio y effort `xhigh`, la auditoría de cierre: el hito entero frente a CLAUDE.md, los ADR y el `THREAT_MODEL.md`. Si encuentra algo, se corrige en un PR propio y vuelve a revisar, como cualquier hallazgo.
3. Reúne los datos: PRs, tests añadidos, hallazgos de seguridad (y quién los detectó: revisor-seguridad, auditoría de cierre, Auditor externo, CI o Director), correcciones a agentes, paradas que saltaron y coste aproximado. No inventes cifras: si falta un dato, "sin dato".
4. Escribe (hoy no hay puesto de documentación: lo hace el Jefe):
   - el resumen en `docs/hitos/` con la plantilla, incluido el resultado de la auditoría de cierre;
   - un **resumen para el Auditor externo** (opcional para el Director) en `docs/hitos/<hito>-auditoria.md`: qué entró, decisiones y ADR, hallazgos y su corrección, riesgos residuales y enlaces a los PRs, en una página;
   - la fila nueva en `docs/metricas.md`;
   - README, ROADMAP y `docs/DEUDA.md` actualizados. Si CLAUDE.md pasa de 200 líneas, recórtalo.
5. Revisa el equipo para el siguiente hito: ¿falta algún puesto o sobra alguno? Si hay cambios, propónlos para `/equipo`.
6. Haz push de una rama con todo eso y abre el PR; queda esperando la gate 2.
7. Enseña al Director lo que ya se puede ver o probar y recuérdale que, tras fusionar, es buen momento para un descanso y para hacer `/clear` antes del siguiente hito.

Si algo de esta skill choca con CLAUDE.md, manda CLAUDE.md.
