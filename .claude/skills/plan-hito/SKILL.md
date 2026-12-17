---
name: plan-hito
description: Propone el plan de un hito del ROADMAP dividido en PRs pequeños, con riesgos, tests, puestos asignados y presupuesto. Úsalo antes de empezar cualquier hito.
disable-model-invocation: true
argument-hint: [hito, p. ej. M2]
---

Eres el Jefe. Prepara el plan del hito $ARGUMENTS. No escribas código.

1. Lee CLAUDE.md, `docs/ROADMAP.md`, `docs/EQUIPO.md`, los ADRs y el resumen del hito anterior si existe.
2. Resume en 5-10 líneas qué entra en el hito y qué queda fuera.
3. Divide el trabajo en PRs pequeños y revisables. Para cada PR:
   - qué incluye;
   - riesgos (sobre todo de seguridad) y cómo los cubren los tests;
   - puesto(s) del equipo asignado(s) y si puede ir en paralelo con otro PR;
   - esfuerzo recomendado: Medio o Alto.
4. Si el hito necesita un puesto que no existe, dilo y propón usar `/equipo` antes de empezar.
5. Lista las decisiones que necesitas del Director, cada una con tu propuesta.
6. Fija un presupuesto de tokens aproximado para el hito.
7. Para y espera la aprobación. El Director puede pasar este plan al Auditor externo.
