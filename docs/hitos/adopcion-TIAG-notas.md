# Notas de la adopción de TIAG (PR #23)

Datos de la adopción del Modelo TIAG (rama `chore/tiag`) para el resumen y la fila de
`docs/metricas.md`. Solo hechos; si falta un dato, "sin dato".

## Primera revisión del `revisor-seguridad` (2026-12-17)

Primer trabajo real del puesto: revisión de solo lectura del diff de `chore/tiag` frente a
`main` (base `07f69af`, 29 archivos), centrada en `.claude/settings.json`,
`.claude/agents/` y los cambios de `CLAUDE.md`. Veredicto: **no fusionar tal cual**; el
texto describe bien la política, pero los controles técnicos solo cubren una parte.

- **Quién los detectó:** el `revisor-seguridad`, con contexto limpio.
- **Total:** 11 hallazgos (3 altos, 5 medios, 3 bajos) y 4 notas informativas.
- **Corrección:** en la misma rama, un commit por bloque (`9a37e93` a `ddb6037`).
- **Estado:** el que dio la segunda revisión; los "a medias" se completan con los
  hallazgos nuevos indicados.

| #   | Severidad | Hallazgo                                                                                                                                   | Estado tras la 2.ª revisión                        |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| 1   | Alta      | Paradas sin control técnico: `git push`, `gh pr create`, `gh repo`, `wrangler`, `npx`/`pnpm dlx` y variantes de `pnpm add` sin preguntar   | Corregido (huecos nuevos: N3, N4, N8)              |
| 2   | Alta      | El `ask` de la fusión se esquiva con `gh alias`, `gh -R`, `gh extension`, `bash -c`, scripts y `gh auth token`; el ADR 0017 lo infravalora | A medias: vías por Bash, residual hasta M0         |
| 3   | Alta      | Falta `disableBypassPermissionsMode`; `settings.local.json` puede rebajar los permisos de la siguiente sesión                              | A medias (N1)                                      |
| 4   | Media     | Ningún control impide a un puesto editar settings, puestos, skills, `CLAUDE.md`, `eslint.config.js`, `package.json` o `.git/hooks`         | A medias (N3, N10)                                 |
| 5   | Media     | La comprobación de los commits de `qa` solo mira rutas: `setup.ts`, ejecución de tests, patrón ambiguo y escritura en la rama ajena        | A medias (N2)                                      |
| 6   | Media     | Faltan rutas de secretos en el `deny` de Read (`.dev.vars.<entorno>`, `.env.<entorno>`, `gh`, `git-credentials`, wrangler, `secrets/`)     | Corregido (rutas menores: N13)                     |
| 7   | Media     | Las skills contradicen las paradas de `CLAUDE.md` (corregir hallazgos sin parar; abrir PR sin pedir permiso para el push)                  | Corregido (resto: N12)                             |
| 8   | Media     | `desarrollador` puede tocar `.github/`, `.claude/` o `CLAUDE.md` si el encargo lo nombra, frente al encargo del Director del inventario    | A medias (N10, N11)                                |
| 9   | Baja      | Los `deny` de force push se esquivan con `+rama`, `--force-with-lease`, `-f` al final; `--delete` libre                                    | A medias (N6, N7)                                  |
| 10  | Baja      | `docs/ROADMAP.md` publica el prefijo del PAT del Director                                                                                  | Corregido en el árbol; sigue en el historial (N14) |
| 11  | Baja      | El diff para el revisor va a un `/tmp` compartido y el nombre de la rama se sanea sin regla escrita                                        | Corregido                                          |

Notas informativas (corregidas): un Documentador que no existe en `metricas.md` y
`/cerrar-hito`; el `deny` de `gh ruleset` solo bloquea lecturas; `/vision` manda rellenar
"líneas TODO" de `CLAUDE.md` que no existen; el modelo por PR de `EQUIPO.md` no aparece
en el frontmatter del `desarrollador`.

## Segunda revisión del `revisor-seguridad` (2026-12-17)

Revisión de las correcciones (de `570cb17` a `ddb6037`) y del PR entero. Veredicto:
**todavía no fusionar**; corregir N1 a N4, N10 y la regla `:*` (N6).

- **Quién los detectó:** el `revisor-seguridad`, con contexto limpio.
- **Total:** 14 hallazgos nuevos (5 medios, 6 bajos y 3 informativos).
- **Corrección:** por orden del Director, en el bloque 1 del siguiente encargo. Las vías
  por Bash (N7, N8 y similares) se documentan en el ADR 0017 como riesgo residual que se
  cierra en M0, sin intentar taparlas todas.

| #   | Severidad | Hallazgo                                                                                                                                       | Qué se hace                                                                          |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| N1  | Media     | `settings.local.json` o `~/.claude/settings.json` escritos por Bash con hooks, `env`, `statusLine` o `apiKeyHelper`; el ADR decía lo contrario | `allowManagedHooksOnly` en el managed; el resto, residual documentado en el ADR      |
| N2  | Media     | `git diff --name-only` detecta renombrados: un `git mv` de un control a `test/` pasa la comprobación de `qa`                                   | `--no-renames` y foto de refs, config y hooks antes y después de `qa`                |
| N3  | Media     | Dependencias sin control: `package.json` de cada paquete, `pnpm-workspace.yaml`, lockfile, `.npmrc`, `pnpx`, `pnpm up`…; frase falsa del ADR   | `ask` en esos archivos y órdenes; frase corregida                                    |
| N4  | Media     | Publicación por `gh release`, `gh gist`, `gh issue`, `gh pr comment/edit/review/close`, `gh run`; claves con `gh ssh-key`/`gpg-key`            | `ask` y `deny` respectivamente                                                       |
| N10 | Media     | Nada comprueba las rutas de la rama del desarrollador; los `ask` anclados no cubren los worktrees                                              | El Jefe lista sus rutas con `--no-renames` y rechaza zonas de control fuera del plan |
| N5  | Baja      | En el managed, `/ruta` puede no anclarse al repo                                                                                               | Rutas absolutas `//home/chito/myzum/…` y comparar antes de reinstalar                |
| N6  | Baja      | La regla `git push * :*` usa la sintaxis antigua de prefijo y es dudosa                                                                        | Quitada                                                                              |
| N7  | Baja      | Push destructivo con `-uf`, `git -C . push -f`, `git -c … push` o `--prune`                                                                    | Residual documentado en el ADR                                                       |
| N8  | Baja      | `claude -p --dangerously-skip-permissions` fuera del repo, `node_modules/.bin/wrangler`, `pnpx`, `env gh`, `/usr/bin/gh`                       | `pnpx` en `ask`; `claude` en `deny` (bloque 4); el resto, residual en el ADR         |
| N9  | Baja      | "`desarrollador` y `qa` no se usan hasta M0" sin control técnico                                                                               | `deny` de `Agent(desarrollador)` y `Agent(qa)` hasta cerrar M0                       |
| N11 | Baja      | Las listas de zonas no coinciden entre CLAUDE.md, el puesto, `EQUIPO.md` e `INVENTARIO.md`                                                     | Una sola lista en CLAUDE.md; los demás la citan                                      |
| N13 | Baja      | Faltan `~/.ssh/**`, `~/.claude/.credentials.json`, `~/.npmrc`, `~/.netrc` y `local/**` en el `deny` de Read                                    | Añadidas                                                                             |
| N12 | Info      | El paso 7 de CLAUDE.md abría el PR sin pedir permiso para el push                                                                              | Reescrito con el nuevo modo de trabajo                                               |
| N14 | Info      | El prefijo del token sigue en el historial del PR #23                                                                                          | Sin reescribir historial: fusión solo con squash y revocación del token en M0        |
| N15 | Info      | El ` *` final también coincide con la orden sin argumentos                                                                                     | Confirmado en la documentación; reglas dobles quitadas y ADR corregido               |
| N16 | Info      | Esta tabla marcaba los 11 hallazgos como corregidos                                                                                            | Actualizada con el estado de la segunda revisión                                     |

## Para la fila de métricas

- Hallazgos de seguridad: 25 (revisor-seguridad: 11 en la primera revisión y 14 en la
  segunda), 0 (Auditor), 0 (CI), 0 (Director).
- Paradas automáticas: 2 (hallazgos de seguridad tras cada revisión).
