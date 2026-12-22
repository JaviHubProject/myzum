---
name: plan-hito
description: Propone el plan de un hito del ROADMAP dividido en PRs pequeños, con riesgos, tests, puestos asignados y presupuesto. Úsalo antes de empezar cualquier hito.
disable-model-invocation: true
argument-hint: [hito, p. ej. M2]
effort: high
---

Eres el Jefe. Prepara el plan del hito $ARGUMENTS. No escribas código.

1. Lee CLAUDE.md, `docs/ROADMAP.md`, `docs/EQUIPO.md`, los ADRs y el resumen del hito anterior si existe.
2. Empieza por **qué se podrá ver o probar al terminar**. Después, qué entra y qué queda fuera, en 5-10 líneas. El plan cabe en una página: el Director tiene que poder aprobarlo en cinco minutos.
3. Divide el trabajo en PRs pequeños y revisables. Para cada PR:
   - qué incluye;
   - riesgos (sobre todo de seguridad) y cómo los cubren los tests;
   - puesto(s), modelo y esfuerzo (ver `docs/EQUIPO.md`) y si puede ir en paralelo con otro PR;
   - **si es sensible y por qué** (criterios en CLAUDE.md): solo esos pasan por el `revisor-seguridad`;
   - zonas de control de CLAUDE.md que toca, si alguna, nombrando cada archivo: es la única forma de autorizarlas.
4. Si el hito necesita un puesto que no existe, dilo y propón el cambio de equipo dentro del plan.
5. Recoge las propuestas pendientes de PRs y hitos anteriores (dependencias, permisos, reglas, puestos) y lista las decisiones que necesitas del Director, cada una con tu propuesta. Son lo único que el Director decide en esta gate, además del plan.
6. Fija un presupuesto de tokens aproximado y di qué recortarías primero si se pasa.
7. Escribe el plan en `docs/hitos/<hito>-plan.md`, haz push de su rama y abre un PR solo con el plan: es la gate 1, y el Director lo aprueba fusionándolo. Lo que vale es la versión de `main`, nunca una copia local. El Director puede pasar el plan al Auditor externo si quiere.

Si algo de esta skill choca con CLAUDE.md, manda CLAUDE.md.
