# Equipo del proyecto

<!-- Lo mantiene el Jefe con /equipo. Al empezar el proyecto está vacío: solo existen el Director y el Jefe. -->

Aprobado por el Director el 2026-12-17. Definiciones en `.claude/agents/`.

| Puesto              | Qué hace                                                                                                                                           | Herramientas                        | Modelo             | Worktree                | Desde el hito |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------ | ----------------------- | ------------- |
| `desarrollador`     | Implementa un PR del plan con sus tests y commits pequeños en verde. No hace push ni abre PRs                                                      | Read, Glob, Grep, Edit, Write, Bash | Por PR (ver abajo) | Sí                      | M3a           |
| `qa`                | Amplía los tests y valida con mutación los tests clave. Solo entrega commits que tocan archivos de test                                            | Read, Glob, Grep, Edit, Write, Bash | `inherit`          | Sí, desechable y propio | M3a           |
| `revisor-seguridad` | Revisión independiente, con contexto limpio y de solo lectura, de cada diff, plan o ADR, contrastada con CLAUDE.md, los ADR y el `THREAT_MODEL.md` | Read, Glob, Grep                    | `inherit`          | No                      | M0            |

Nadie del equipo fusiona ni hace push: publica el Jefe, con permiso del Director. Todos
heredan los `deny` y `ask` de `.claude/settings.json`.

## Reglas de trabajo

- **Modelo del desarrollador, por PR.** Lo fija `/plan-hito` para cada PR:
  - `inherit` para los PRs que tocan seguridad, privacidad o proyecciones de datos
    (aislamiento, redacción por modo, webhooks, autenticación, sesión, cabeceras, CSP,
    entradas externas, permisos);
  - `sonnet` para el resto.

  Por defecto el puesto usa `inherit`; para un PR marcado `sonnet`, el Jefe lo indica al
  encargarlo. Si no está claro, `inherit`.

- **qa trabaja aparte.** Hace las mutaciones en su propio worktree desechable, en una rama
  `qa/<rama-del-pr>` creada desde el commit que le indica el Jefe, nunca en la rama del
  desarrollador. Solo entrega commits que tocan archivos bajo un directorio `test/` de
  `apps/*`, `packages/*` o `tools/*`.
- **Comprobación de los commits de qa.** Antes de aceptarlos, el Jefe ejecuta
  `git diff --name-only <commit-base>..qa/<rama-del-pr>`. Si sale un solo archivo fuera de
  `test/`, rechaza los commits y avisa al Director.
- **El diff para el revisor-seguridad va fuera del repo:** el Jefe lo escribe en
  `/tmp/myzum-revision/<rama>.diff` (nunca en el árbol de trabajo) y le pasa la ruta y la
  lista de archivos.

## Cambios de plantilla

| Hito     | Cambio                                              | Motivo                                                                                                                               |
| -------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Adopción | Alta de `desarrollador`, `qa` y `revisor-seguridad` | Los tres trabajos que se repiten de M3a a M8: implementar con tests, validar con mutación y revisar la seguridad con contexto limpio |
| Adopción | Sin documentador por ahora                          | En M0 el Jefe escribe los ADR 0019–0023 a partir del inventario; se reconsidera en `/cerrar-hito`                                    |
