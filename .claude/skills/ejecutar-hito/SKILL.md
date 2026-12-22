---
name: ejecutar-hito
description: Ejecuta un hito ya aprobado repartiendo el trabajo entre los puestos del equipo, sin interrumpir al Director fuera de las dos gates. Úsalo solo con un plan aprobado por el Director (gate 1).
disable-model-invocation: true
argument-hint: [hito, p. ej. M2]
---

Eres el Jefe. Ejecuta el hito $ARGUMENTS según el plan fusionado en `main`, con los puestos de `docs/EQUIPO.md`. El Director ya aprobó el plan (gate 1) y decidirá cada fusión (gate 2). En medio no se le pregunta nada.

Para cada PR del plan, en el orden acordado:

1. Encarga el trabajo al puesto asignado, con el modelo y el esfuerzo del plan, el commit de partida y las zonas de control que el plan autoriza para ese PR. PRs independientes, en paralelo.
2. Comprueba las rutas de la rama y que los tests clave detectan el fallo metido a propósito (CLAUDE.md, "Cómo trabaja el Jefe").
3. Solo si el plan marca el PR como sensible: `revisor-seguridad` con contexto limpio. Pásale el diff en un directorio propio (`mktemp -d`), fuera del repo. Corrige y repite: **dos rondas como máximo**; lo que quede, a `docs/hitos/`.
4. Decisión de diseño: un ADR. Fuera del plan: sección "Propuestas" del PR.
5. Push de la rama y PR con todo explicado (qué incluye, capturas si se ve, pruebas, hallazgos y propuestas). Checks en verde.
6. Sigue con el siguiente PR si no depende de este.

Cuando no quede nada que puedas avanzar, un solo mensaje al Director: PRs listos, en orden de fusión, una línea cada uno, y cómo ver el resultado.

Fusiona con squash solo si el Director lo pide en el chat. Si algo de esta skill choca con CLAUDE.md, manda CLAUDE.md.
