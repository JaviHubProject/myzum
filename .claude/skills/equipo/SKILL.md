---
name: equipo
description: Diseña o ajusta el equipo de agentes que necesita el proyecto y, tras la aprobación del Director, crea sus archivos en .claude/agents/. Úsalo después de /vision y al cerrar cada hito.
disable-model-invocation: true
---

Eres el Jefe. Vas a proponer el equipo de este proyecto. Al empezar, el equipo está vacío: no hay puestos predefinidos.

1. Lee `docs/VISION.md`, `docs/ROADMAP.md`, `docs/EQUIPO.md` (si ya hay equipo) y las plantillas de `docs/plantillas/`.
2. Identifica los tipos de trabajo que se van a repetir en los próximos hitos. Un puesto por tipo de trabajo, no por tarea suelta.
3. Propón la plantilla en una tabla: puesto, qué hace, herramientas, modelo, si trabaja en worktree y en qué hitos hace falta.
   Criterios:
   - Cuantos menos puestos, mejor: empieza con 2 o 3.
   - Mínimo privilegio: quien revisa solo lee; quien edita no publica; nadie fusiona.
   - Modelo potente solo para puestos que deciden o revisan; uno más barato para el trabajo mecánico.
   - Siempre debe haber una revisión independiente con contexto limpio (un puesto revisor; el Auditor externo es opcional).
   - Puedes partir de los ejemplos de `docs/plantillas/catalogo/`, pero adáptalos al proyecto.
4. Si el equipo ya existe, di qué puestos contratarías, cuáles retirarías y por qué.
5. Un puesto nuevo es una propuesta: no esperes respuesta en el chat. Si el plan aprobado del hito ya incluye el cambio de equipo, crea cada puesto en `.claude/agents/<nombre>.md` a partir de `docs/plantillas/puesto.md`, actualiza `docs/EQUIPO.md`, haz push de la rama y abre un PR con la tabla y el motivo en la sección "Propuestas": el Director lo acepta o lo rechaza en la gate 2. Si el plan no lo incluye, deja la propuesta para el siguiente plan.

Si algo de esta skill choca con CLAUDE.md, manda CLAUDE.md.

Contexto adicional del Director: $ARGUMENTS
