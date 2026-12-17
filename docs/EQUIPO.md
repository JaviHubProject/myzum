# Equipo del proyecto

<!-- Lo mantiene el Jefe con /equipo. Al empezar el proyecto está vacío: solo existen el Director y el Jefe. -->

Aprobado por el Director el 2026-12-17. Definiciones en `.claude/agents/`.

| Puesto              | Qué hace                                                                                                                                           | Herramientas                        | Modelo             | Worktree                | Desde el hito |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------ | ----------------------- | ------------- |
| `desarrollador`     | Implementa un PR del plan con sus tests y commits pequeños en verde. No hace push ni abre PRs                                                      | Read, Glob, Grep, Edit, Write, Bash | Por PR (ver abajo) | Sí                      | M3a           |
| `qa`                | Amplía los tests y valida con mutación los tests clave. Solo entrega commits que tocan archivos de test                                            | Read, Glob, Grep, Edit, Write, Bash | `inherit`          | Sí, desechable y propio | M3a           |
| `revisor-seguridad` | Revisión independiente, con contexto limpio y de solo lectura, de cada diff, plan o ADR, contrastada con CLAUDE.md, los ADR y el `THREAT_MODEL.md` | Read, Glob, Grep                    | `inherit`          | No                      | M0            |

Nadie del equipo fusiona ni hace push: publica el Jefe, con permiso del Director.
`desarrollador` y `qa` (que tienen Bash) no se usan hasta cerrar M0 (ADR 0017). Todos
heredan los `deny` y `ask` de `.claude/settings.json`.

## Reglas de trabajo

- **Modelo del desarrollador, por PR.** Lo fija `/plan-hito` para cada PR:
  - `inherit` para los PRs que tocan seguridad, privacidad o proyecciones de datos
    (aislamiento, redacción por modo, webhooks, autenticación, sesión, cabeceras, CSP,
    entradas externas, permisos);
  - `sonnet` para el resto.

  El frontmatter del puesto fija `inherit` como valor por defecto y su descripción
  recuerda la regla. Para un PR marcado `sonnet`, el Jefe invoca el puesto con el
  parámetro `model: sonnet`. Si no está claro, `inherit`.

- **qa trabaja aparte.** Hace las mutaciones en su propio worktree desechable, en una rama
  `qa/<rama-del-pr>` creada desde el commit que le indica el Jefe, nunca en la rama del
  desarrollador, y no mueve otras ramas. Solo entrega commits que tocan archivos que
  cumplen el patrón exacto `^(apps|packages|tools)/[^/]+/test/`.
- **Comprobación de los commits de qa** (antes de aceptarlos y de ejecutar nada sobre
  ellos):
  1. El head de la rama del desarrollador sigue siendo el que el Jefe anotó al encargar a
     `qa`.
  2. `git diff --name-only <commit-base>..qa/<rama-del-pr> | grep -Ev '^(apps|packages|tools)/[^/]+/test/'`
     no devuelve nada.
  3. El Jefe lee el contenido de cualquier setup de tests modificado (`setupFiles`,
     `globalSetup`, `test/setup*`) y de los tests de canarios modificados.

  Si algo falla, rechaza los commits y avisa al Director.

- **Zonas que necesitan autorización del Director:** un puesto solo toca `.github/`,
  `.claude/`, `CLAUDE.md` o el `package.json` raíz si el Director lo autoriza de forma
  explícita en el chat; el encargo cita esa autorización.
- **El diff para el revisor-seguridad va fuera del repo:** el Jefe crea un directorio
  propio con permisos 700 (`mktemp -d /tmp/myzum-revision.XXXXXX`), escribe en él
  `<rama>.diff` (con cada `/` cambiada por `-`) y le pasa la ruta y la lista de archivos.

## Cambios de plantilla

| Hito     | Cambio                                              | Motivo                                                                                                                               |
| -------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Adopción | Alta de `desarrollador`, `qa` y `revisor-seguridad` | Los tres trabajos que se repiten de M3a a M8: implementar con tests, validar con mutación y revisar la seguridad con contexto limpio |
| Adopción | Sin documentador por ahora                          | En M0 el Jefe escribe los ADR 0019–0023 a partir del inventario; se reconsidera en `/cerrar-hito`                                    |
