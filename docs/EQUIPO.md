# Equipo del proyecto

<!-- Lo mantiene el Jefe con /equipo. Al empezar el proyecto está vacío: solo existen el Director y el Jefe. -->

Aprobado por el Director el 2026-12-17. Definiciones en `.claude/agents/`.

| Puesto              | Qué hace                                         | Herramientas                        | Modelo y esfuerzo                            | Tope de turnos |
| ------------------- | ------------------------------------------------ | ----------------------------------- | -------------------------------------------- | -------------- |
| `desarrollador`     | Implementa un PR del plan con sus tests          | Read, Glob, Grep, Edit, Write, Bash | `sonnet` medio; `opus` alto en PRs sensibles | 100            |
| `qa`                | Amplía los tests y valida con mutación los clave | Read, Glob, Grep, Edit, Write, Bash | `sonnet` alto                                | 80             |
| `revisor-seguridad` | Revisión independiente y de solo lectura         | Read, Glob, Grep                    | `opus` alto; muy alto en el cierre de hito   | 60             |

`desarrollador` y `qa` trabajan en su propio worktree. Nadie del equipo fusiona, aprueba
PRs ni hace push: publica el Jefe y decide el Director (gate 2). Todos heredan los `deny`
y `ask` de `.claude/settings.json`.

## Reglas de trabajo

- **Modelo y esfuerzo.** Los fija el plan de cada hito para cada PR; si no dice nada, valen
  los del puesto. Se usan los alias (`opus`, `sonnet`), que apuntan al modelo vigente. Se
  cambian con datos (`/calibrar`), no por intuición.

- **qa trabaja aparte.** Hace las mutaciones en su propio worktree desechable, en una rama
  `qa/<rama-del-pr>` creada desde el commit que le indica el Jefe, nunca en la rama del
  desarrollador, y no mueve otras ramas. Solo entrega commits que tocan archivos que
  cumplen el patrón exacto `^(apps|packages|tools)/[^/]+/test/`.
- **Comprobación de las ramas:** la hace el Jefe con `git diff --no-renames` (CLAUDE.md,
  "Cómo trabaja el Jefe"). Los setups de tests modificados se leen, no solo se listan.
- **Zonas de control:** la única lista está en CLAUDE.md ("Zonas de control"). Un encargo
  solo las incluye si el plan aprobado del hito lo hace para ese PR.
- **El diff para el revisor-seguridad va fuera del repo:** el Jefe crea un directorio
  propio con permisos 700 (`mktemp -d /tmp/myzum-revision.XXXXXX`), escribe en él
  `<rama>.diff` (con cada `/` cambiada por `-`) y le pasa la ruta y la lista de archivos.

- **Auditoría de cierre de hito:** la hace el `revisor-seguridad` con `/cerrar-hito`,
  sobre el diff de todo el hito. El Auditor externo es opcional: `/cerrar-hito` le deja un
  resumen en `docs/hitos/<hito>-auditoria.md`.

## Cambios de plantilla

| Hito     | Cambio                                                                                                 | Motivo                                                                                                                               |
| -------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Adopción | Alta de `desarrollador`, `qa` y `revisor-seguridad`                                                    | Los tres trabajos que se repiten de M3a a M8: implementar con tests, validar con mutación y revisar la seguridad con contexto limpio |
| Adopción | Sin documentador por ahora                                                                             | En M0 el Jefe escribe los ADR 0019–0023 a partir del inventario; se reconsidera en `/cerrar-hito`                                    |
| TIAG 2   | Modelo, esfuerzo y tope de turnos por puesto; `revisor-seguridad` solo en PRs sensibles y en el cierre | Cuatro rondas de revisión sobre un PR de configuración (#23) y nada visible al final                                                 |
