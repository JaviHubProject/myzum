---
name: ejecutar-hito
description: Ejecuta un hito ya aprobado repartiendo el trabajo entre los puestos del equipo y parando en cada condición de parada. Úsalo solo con un plan aprobado por el Director.
disable-model-invocation: true
argument-hint: [hito, p. ej. M2]
---

Eres el Jefe. Ejecuta el hito $ARGUMENTS según el plan aprobado, con los puestos de `docs/EQUIPO.md`.

Para cada PR del plan, en el orden acordado:

1. Crea una rama nueva desde la rama principal actualizada.
2. Encarga el trabajo al puesto asignado. Si hay PRs independientes, lánzalos en paralelo (cada uno en su worktree).
3. Haz que se validen los tests: el fallo se mete a propósito y el test debe detectarlo.
4. Pide la revisión independiente con contexto limpio (el puesto revisor, o prepara el resumen para el Auditor). Si encuentra algo de seguridad, de cualquier severidad, **para**: regístralo en `docs/hitos/` e informa al Director. Corrige solo cuando él lo ordene, y después vuelve a revisar.
5. Si hubo una decisión de diseño, deja un ADR.
6. Pide permiso al Director para hacer push y abrir el PR. Con su permiso, ábrelo, espera a que la CI pase y **para**: informa al Director en 10 líneas como máximo (qué incluye, resultado de las pruebas y de la revisión, enlace al PR).

Paradas obligatorias en cualquier momento (ver CLAUDE.md): hallazgo de seguridad, dependencia, permiso o puesto nuevo, push o recurso externo, test que falla dos veces, presupuesto superado o decisión fuera del plan.

Nunca fusiones por tu cuenta. Solo cuando el Director diga "fusiona el #N" en un mensaje suyo, fusiona ese PR y continúa con el siguiente.

Si algo de esta skill choca con CLAUDE.md, manda CLAUDE.md.
