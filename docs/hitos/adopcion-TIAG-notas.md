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
- **Corrección:** en la misma rama, un commit por bloque, por orden del Director.

| #   | Severidad | Hallazgo                                                                                                                                   | Bloque de corrección   | Estado    |
| --- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | --------- |
| 1   | Alta      | Paradas sin control técnico: `git push`, `gh pr create`, `gh repo`, `wrangler`, `npx`/`pnpm dlx` y variantes de `pnpm add` sin preguntar   | 3. Publicación         | Corregido |
| 2   | Alta      | El `ask` de la fusión se esquiva con `gh alias`, `gh -R`, `gh extension`, `bash -c`, scripts y `gh auth token`; el ADR 0017 lo infravalora | 1. Secretos · 5. ADR   | Corregido |
| 3   | Alta      | Falta `disableBypassPermissionsMode`; `settings.local.json` puede rebajar los permisos de la siguiente sesión                              | 2. Bypass              | Corregido |
| 4   | Media     | Ningún control impide a un puesto editar settings, puestos, skills, `CLAUDE.md`, `eslint.config.js`, `package.json` o `.git/hooks`         | 2. Bypass · 4. Puestos | Corregido |
| 5   | Media     | La comprobación de los commits de `qa` solo mira rutas: `setup.ts`, ejecución de tests, patrón ambiguo y escritura en la rama ajena        | 4. Puestos             | Corregido |
| 6   | Media     | Faltan rutas de secretos en el `deny` de Read (`.dev.vars.<entorno>`, `.env.<entorno>`, `gh`, `git-credentials`, wrangler, `secrets/`)     | 1. Secretos            | Corregido |
| 7   | Media     | Las skills contradicen las paradas de `CLAUDE.md` (corregir hallazgos sin parar; abrir PR sin pedir permiso para el push)                  | 5. Coherencia          | Corregido |
| 8   | Media     | `desarrollador` puede tocar `.github/`, `.claude/` o `CLAUDE.md` si el encargo lo nombra, frente al encargo del Director del inventario    | 4. Puestos             | Corregido |
| 9   | Baja      | Los `deny` de force push se esquivan con `+rama`, `--force-with-lease`, `-f` al final; `--delete` libre                                    | 3. Publicación         | Corregido |
| 10  | Baja      | `docs/ROADMAP.md` publica el prefijo del PAT del Director                                                                                  | 1. Secretos            | Corregido |
| 11  | Baja      | El diff para el revisor va a un `/tmp` compartido y el nombre de la rama se sanea sin regla escrita                                        | 4. Puestos             | Corregido |

Notas informativas (bloque 5, corregidas): un Documentador que no existe en `metricas.md` y
`/cerrar-hito`; el `deny` de `gh ruleset` solo bloquea lecturas; `/vision` manda rellenar
"líneas TODO" de `CLAUDE.md` que no existen; el modelo por PR de `EQUIPO.md` no aparece
en el frontmatter del `desarrollador`.

**Límite declarado por el revisor:** no pudo comprobar el comportamiento exacto del
harness con los patrones (comodín final, `gh -R`, envoltorios como `timeout` o `env`,
recarga en caliente de los settings).

## Para la fila de métricas

- Hallazgos de seguridad: 11 (revisor-seguridad), 0 (Auditor), 0 (CI), 0 (Director).
- Paradas automáticas: 1 (hallazgo de seguridad tras la primera revisión).
