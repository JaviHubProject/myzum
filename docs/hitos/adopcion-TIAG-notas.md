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

## Tercera revisión del `revisor-seguridad` (2026-12-17)

Revisión de los cinco bloques del nuevo modo de trabajo (de `ddb6037` a `7cc9e23`).
Veredicto: **todavía no fusionar**. El diff no incluía `5be7ae4` (la regla de
excepciones), así que la cuarta revisión se hizo sobre el HEAD real.

- **Total:** 2 altos, 6 medios, 6 bajos y 2 informativos.
- **Criterio del Director:** se corrigen los altos y los medios que no son otra vía de
  esquivar por Bash; esas vías van al ADR 0017 como residuales; el resto, aquí.

| #   | Severidad | Hallazgo                                                                                                         | Qué se hizo                                                                                                                |
| --- | --------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| A1  | Alta      | La regla de excepciones a un `ask` relajaba un control sin ADR y admitía frases genéricas                        | Acotada y registrada en el ADR 0017 (`64cc2a5`); el Director la mantiene                                                   |
| A2  | Alta      | Con el `allow` y `acceptEdits`, editar un test y lanzar `pnpm test` ejecuta código; un worktree evitaba el `ask` | `ask` en las copias de zonas de control dentro de `.claude/worktrees/`; ejecución de tests, residual en el ADR (`421069b`) |
| M1  | Media     | El managed nuevo quitaba los `ask` de fusión, API y push                                                         | Dos versiones del managed: antes y después de M0 (`44a4feb`)                                                               |
| M2  | Media     | La fase 2 quitaba los `ask` de lo que actúa en el CT antes de la gate 2                                          | Se mantienen en la fase 2; `pnpm add` sigue en `allow` por decisión del Director (`830253f`)                               |
| M3  | Media     | La fase 2 daba por cerrado en M0 más de lo que M0 cierra                                                         | Riesgos permanentes en el ADR; ruleset de force push en todas las ramas y comprobación de credenciales en M0 (`830253f`)   |
| M4  | Media     | Cualquiera podía añadir una zona de control al plan sin que se notara                                            | Plan en su propio PR y encargos que citan el commit de `main` (`733fbd5`)                                                  |
| M5  | Media     | Relajar un control en el mismo PR anula sus checks                                                               | Cada relajación en un PR propio (`733fbd5`)                                                                                |
| M6  | Media     | Un indicio de compromiso se trataba como un hallazgo más                                                         | Para el hito y avisa al Director (`733fbd5`)                                                                               |

Pendientes (bajos e informativos, sin corregir):

- **B1 (corregido antes del plan de M0):** `Bash(*wrangler * delete*)` no coincidía con
  `wrangler delete`, que borra el Worker en producción. Se añadieron
  `Bash(*wrangler delete*)`, `Bash(*wrangler deployments*)` y `Bash(*wrangler triggers *)`
  a `.claude/settings.json`, a los dos managed y a `settings-tras-M0.json`. Comprobado en la
  sesión: antes del cambio `wrangler delete --help` solo preguntaba; después se deniegan
  `wrangler delete`, `npx wrangler delete`, `node_modules/.bin/wrangler deployments`,
  `pnpm exec wrangler triggers deploy`, `wrangler versions deploy`, `wrangler rollback` y
  `wrangler secret put|delete`.
- **B2 [Bash]:** `git diff --output=<ruta>` y `git log --output=<ruta>` escriben en
  cualquier archivo y están en `allow`.
- **B3:** fuera de las zonas de control o sin `ask`: `CLAUDE.local.md`,
  `.claude/rules/**`, `.claude/hooks/**`, `vitest.config.ts`,
  `apps/worker/wrangler.jsonc` y la CSP de `apps/worker/src/security/headers.ts`.
- **B4:** en la fase 2, el `allow` de `git branch`, `git worktree` y `git stash` permite
  `git branch -f`, `git worktree remove --force` y `git stash clear`.
- **B5:** denegar `desarrollador` y `qa` no impide usar `general-purpose`, que tiene Bash.
- **B6:** contradicciones: `/cerrar-hito` edita `CLAUDE.md` sin plan; CLAUDE.md manda
  escribir en `docs/security/`, que es zona de control; el ADR dice que el `deny` de push
  a `main` no se amplía a otras formas, y ahora sí se amplía; "solo dos gates" frente a
  "fusiona el #N" y la confirmación de cada push hasta M0.
- **Info:** el token del bot no tendrá permiso Workflows (buen control, conviene
  escribirlo); `EQUIPO.md` dice que los puestos heredan `deny` y `ask`, y también heredan
  `allow`.

## Cuarta revisión del `revisor-seguridad` (2026-12-17)

Revisión de `7cc9e23` a `733fbd5` sobre el HEAD real. Sin altos nuevos. Es la segunda y
última ronda que autorizó el Director; las correcciones de H1 y H2 (`204ac98`) no se han
vuelto a revisar.

| #   | Severidad    | Hallazgo                                                                                            | Qué se hizo                                                  |
| --- | ------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| H1  | Media        | La excepción a un `ask` permitía editar por Bash archivos que ejecutan código o cambian permisos    | Excluidos de la excepción (`204ac98`)                        |
| H2  | Media        | Citar `<sha>:ruta` no prueba que el commit esté en `main`                                           | `git merge-base --is-ancestor` con `origin/main` (`204ac98`) |
| H3  | Baja [Bash]  | Un worktree fuera de `.claude/worktrees/` evita el `ask`; zonas de control sin `ask`                | Residual en el ADR 0017                                      |
| H4  | Media [Bash] | Opciones de pnpm en la orden (`--allow-build`, `--config.*`…) cambian su configuración en la fase 2 | Residual en el ADR 0017                                      |

Pendientes (bajos, sin corregir):

- **H5:** la tarea final de M0 no dice que haya que instalar como root el managed de
  después de M0, y la ROADMAP no dice que haya que instalar ya el de antes; el ADR pide
  comparar con "la de `main` aprobada", que aún no existe (comparar con el commit
  revisado de #23).
- **H6:** el paso 3c de M0 choca con `gh auth setup-git` (hace falta un helper) y no
  comprueba `GH_TOKEN`/`GITHUB_TOKEN`, `git remote -v` ni `ssh-add -l`.
- **H7:** el propio PR #23 mezcla relajaciones (`gh pr merge` de `deny` a `ask`, `allow`,
  `acceptEdits`) con el resto, en contra de la regla que introduce. Declararlo como la
  excepción de la adopción.
- **H8:** el ADR dice "las dos revisiones" y tiene listas de rutas desactualizadas (en
  "Los archivos de control piden confirmación" y "Push destructivo") y una definición de
  indicio de compromiso más estrecha que la de CLAUDE.md.

## Cierre de M0 (2026-12-17)

- PRs: #24 (B1), #25 (token del bot y fase 2, propuesta) y #26 (plan de M0); después, el
  Director cambió el rumbo y M0 se cierra con la versión simple de este PR (ADR 0017,
  "Cierre de M0"): sin cuenta de máquina, con la cuenta de Chito y `ask` solo en
  `git push` y `gh pr merge`.
- Hallazgos: el `revisor-seguridad` revisó #24, #25 y #26 dos veces (12 hallazgos en la
  primera, cerrados; 2 bajos y 1 informativo en la segunda).
- Incidencia del Jefe: escribió por Bash archivos de permisos protegidos con `ask`; lo
  detectó, lo revirtió y repitió las ediciones con Edit y Write.

## Para la fila de métricas

- Hallazgos de seguridad: 49 (revisor-seguridad: 11, 14, 16 y 8 en las cuatro
  revisiones), 0 (Auditor), 0 (CI), 0 (Director).
- Paradas automáticas: 2 (tras la primera y la segunda revisión; desde el modo de dos
  gates, los hallazgos se corrigen sin parar).
- Correcciones al agente: el Director acotó las ediciones por Bash que esquivan un `ask`.
