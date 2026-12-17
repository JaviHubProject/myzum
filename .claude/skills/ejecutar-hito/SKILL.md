---
name: ejecutar-hito
description: Ejecuta un hito ya aprobado repartiendo el trabajo entre los puestos del equipo, sin interrumpir al Director fuera de las dos gates. Úsalo solo con un plan aprobado por el Director (gate 1).
disable-model-invocation: true
argument-hint: [hito, p. ej. M2]
---

Eres el Jefe. Ejecuta el hito $ARGUMENTS según el plan aprobado, con los puestos de `docs/EQUIPO.md`. El Director solo interviene en las dos gates: ya aprobó el plan (gate 1) y aprobará cada PR en GitHub (gate 2).

Para cada PR del plan, en el orden acordado:

1. Crea una rama nueva desde la rama principal actualizada.
2. Encarga el trabajo al puesto asignado, con las zonas de control que el plan autoriza para ese PR (si alguna). Si hay PRs independientes, lánzalos en paralelo (cada uno en su worktree).
3. Comprueba las ramas de `qa` y del desarrollador como dice CLAUDE.md ("Cómo trabaja el Jefe") y haz que se validen los tests: el fallo se mete a propósito y el test debe detectarlo.
4. Pide la revisión independiente al `revisor-seguridad`, con contexto limpio. Si encuentra algo de seguridad, de cualquier severidad, corrígelo y vuelve a pedir la revisión; anótalo en `docs/hitos/` y explícalo en el PR.
5. Si hubo una decisión de diseño, deja un ADR. Lo que esté fuera del plan (dependencia, permiso, regla, puesto) va como propuesta explícita en el PR o al siguiente plan.
6. Haz push de la rama (nunca a `main`), abre el PR con todo explicado (qué incluye, pruebas, revisiones, hallazgos corregidos y propuestas) y deja los checks en verde. El PR queda esperando la gate 2; sigue con el siguiente PR si no depende de él.

Situaciones que no interrumpen al Director (ver CLAUDE.md): con un presupuesto superado, un test que falla dos veces por el mismo motivo o un bloqueo, paras ese trabajo y dejas una nota en el PR o en `docs/hitos/`.

Merge Gate (CLAUDE.md): nunca apruebes un PR. Tras M0, al abrir cada PR activa `gh pr merge --auto --squash`; GitHub lo fusiona cuando el Director lo aprueba. Hasta M0, fusiona con squash solo cuando el Director lo pida en el chat.

Si algo de esta skill choca con CLAUDE.md, manda CLAUDE.md.
