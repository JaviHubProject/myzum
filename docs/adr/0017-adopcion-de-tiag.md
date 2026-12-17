# ADR 0017: Adopción del Modelo TIAG y permisos de los agentes

- **Estado:** Aceptada
- **Fecha:** 2026-12-17
- **Hito:** M3 (en pausa durante la adopción)

## Contexto

Myzum se desarrolla con Claude Code. Adoptamos el Modelo TIAG (Team IAGents):

- **Director:** Chito, que aprueba y ordena cada fusión.
- **Jefe:** la sesión principal.
- **Equipo:** subagentes en `.claude/agents/`.
- **Auditor externo:** otra IA en una sesión aparte.

El kit trae `.claude/settings.json` con acciones que se deniegan a los agentes. Dos de sus
reglas no encajaban con este repo:

- **`gh pr merge` estaba en `deny`.** CLAUDE.md permite fusionar cuando Chito lo pide
  explícitamente, y la skill `/ejecutar-hito` también ("cuando el Director diga
  "fusiona", hazlo"). Con `deny`, esas órdenes no se pueden cumplir y la tentación es
  sortear la regla, por ejemplo con `gh api` o desactivando el archivo.
- **Las reglas `Read` solo cubrían la raíz.** Nuestros secretos de desarrollo están en
  `apps/worker/.dev.vars`, y `Read(./.env.*)` habría bloqueado también los
  `.example`, que no son secretos.

## Decisión

- **Copia del kit:** se copian `.claude/` y las plantillas de `docs/` sin sobrescribir
  nada. CLAUDE.md fusiona los papeles y las paradas de TIAG con las reglas que ya había,
  y en caso de conflicto mandan las del repo.
- **`gh pr merge` pasa de `deny` a `ask`.** Fusionar exige dos cosas a la vez: que Chito
  lo pida en un mensaje suyo (regla de CLAUDE.md) y que lo confirme en el diálogo de
  permisos (regla del harness). Es más seguro que el estado anterior a TIAG, en el que
  solo lo frenaba el texto de CLAUDE.md: una instrucción inyectada en un archivo, un
  issue o la salida de una herramienta ya no basta para fusionar con `gh pr merge`,
  porque hace falta un clic humano. Y es más honesto que `deny`, que se saltaría con la
  primera orden legítima de fusionar.
- **`gh api` también pasa a `ask`.** Cualquier llamada a la API de GitHub con `gh`,
  incluida `gh api .../pulls/N/merge`, pide confirmación. Así la vía alternativa para
  fusionar queda cubierta igual que `gh pr merge`, sin esperar a M0. Las lecturas con
  `gh api` también preguntarán; es un coste aceptado, porque `gh pr view` y
  `gh pr checks` cubren lo habitual sin aviso.
- **Lectura de secretos locales denegada a cualquier profundidad:**
  `Read(**/.dev.vars)`, `Read(**/.dev.vars.*)`, `Read(**/.env)`, `Read(**/.env.*)` y
  `Read(**/secrets/**)`, más las credenciales del CT: `~/.config/gh/**`,
  `~/.git-credentials` y la configuración OAuth de wrangler (`~/.config/.wrangler/config/`
  y `~/.wrangler/config/`). Wrangler admite `.dev.vars.<entorno>` y `.env.<entorno>`, así
  que no basta con el nombre exacto. Las reglas de permisos no admiten excepciones (un
  `deny` gana siempre), así que los `*.example` también quedan fuera de la herramienta de
  lectura; no son secretos y se leen con `cat` o en el editor. `.gitignore` ignora
  `.dev.vars*` y `.env*` salvo `!*.example`.
- **`gh auth`, `gh alias` y `gh extension` (y su alias `gh ext`) en `deny`.** Con
  `gh auth token`, el token de Chito acabaría en el contexto del agente; un alias de `gh` o una
  extensión ejecutan cualquier subcomando con un texto que no coincide con las reglas.
- **Modo bypass desactivado:** `"disableBypassPermissionsMode": "disable"`. Sin él,
  arrancar con `--dangerously-skip-permissions` o en modo bypass quitaría todos los
  `ask`, incluido el de la fusión.
- **Los archivos de control piden confirmación al editarlos** (`ask` con reglas `Edit`,
  que valen para todas las herramientas que escriben archivos, también Write):
  `/.claude/settings*.json` (incluye `settings.local.json`, que no pasa por PR y tiene
  prioridad sobre `settings.json`), `/.claude/agents/**`, `/.claude/skills/**`,
  `/CLAUDE.md`, `/eslint.config.js`, el `/package.json` raíz (la CI ejecuta sus scripts)
  y `/.git/**` (los hooks se comparten entre worktrees). Las rutas que empiezan por `/`
  son relativas a la raíz del proyecto, así que no cubren `.claude/worktrees/`.
- **Publicar y añadir dependencias pide confirmación** (`ask`), para que las paradas
  obligatorias de CLAUDE.md tengan un control detrás: `git push`, `gh pr create`,
  `gh repo`, `gh workflow`, `gh variable`, `wrangler` (también con `npx`, `pnpm exec`,
  `pnpm dlx` o tras un `--filter`), `npx`, `pnpm dlx`, `pnpm add`/`i`/`install` con
  argumentos (también tras `--filter` o `-F`) y cualquier `npm`. `pnpm install` a secas
  queda libre: instala lo que ya fija el lockfile.
- **Push destructivo denegado:** además del push a `main`, cualquier `git push` con
  `--force`, `--force-with-lease`, `-f`, `+rama`, `--delete`, `-d`, `--mirror` o el
  refspec `:rama`, esté donde esté la opción. El ruleset solo protege `main`; las ramas de
  PR dependen de esta regla.
- **Managed settings del CT:** `disableBypassPermissionsMode`, los `deny` críticos y los
  `ask` de la fusión, del push y de los settings, en
  [`docs/security/managed-settings.json`](../security/managed-settings.json). Chito lo
  instala como root en `/etc/claude-code/managed-settings.json`
  (`install -o root -g root -m 644`); tiene prioridad sobre los settings del usuario y
  del proyecto, y ningún agente puede cambiarlo. Si cambia la copia del repo, Chito
  vuelve a instalarla.

## Alternativas consideradas

- **Mantener `gh pr merge` en `deny` y que Chito fusione siempre desde la web:** es más
  restrictivo, pero rompe el flujo aprobado de "fusiona el #N" y no protege más: `deny`
  sobre un comando concreto no impide otras vías como `gh api .../merge`.
- **`Read(./.env.*)` como en el kit:** solo cubría la raíz, no `apps/worker/`.

## Consecuencias

- **Push directo a la rama principal: control duro en el servidor.** El ruleset `main`
  (activo, sobre la rama por defecto, bypass list vacía, `current_user_can_bypass: never`)
  exige PR, prohíbe force push y borrado, y pide los checks de CI y CodeQL. GitHub rechaza
  cualquier push directo a `main`, se escriba como se escriba el comando y lo lance quien
  lo lance, incluido el token de Chito. Por eso el `deny` de push a `main` en
  `settings.json` es solo una primera barrera y no se amplía a otras formas
  (`HEAD:main`, `refs/heads/main`…).
- **Fusionar un PR: hoy solo hay controles del cliente.** El ruleset no lo impide: con 0
  aprobaciones obligatorias, quien tiene permiso de escritura fusiona cualquier PR con los
  checks en verde, y el agente usa el token de Chito, así que GitHub lo ve como Chito.
  Lo frenan el aviso de permisos (`gh pr merge` y `gh api` en `ask`, y también `curl` y
  `wget`) y la regla escrita en CLAUDE.md.
- **El `ask` es una barrera blanda, no un control de acceso.** Las reglas de Bash
  comparan el texto del comando, así que cualquier vía que no coincida con los patrones
  fusiona, publica o instala sin preguntar. La primera revisión del `revisor-seguridad`
  (notas en `docs/hitos/adopcion-TIAG-notas.md`) encontró estas:
  - un alias de `gh` (`gh alias set m 'pr merge'` y luego `gh m 23`) o una extensión de
    `gh`, que ejecuta código arbitrario (ahora en `deny`);
  - opciones antes del subcomando: `gh -R o/r pr merge` o `gh pr -R o/r merge`;
  - `bash -c '…'`, `sh -c '…'`, o un script escrito con Write y ejecutado después;
  - `pnpm run <script>` o cualquier script del repo que llame a `gh`, `git push` o
    `wrangler`;
  - un cliente HTTP en `node -e` con el token de `gh auth token` (ahora en `deny`; el
    token sigue en el disco del CT y se puede leer por Bash);
  - un hook de `.git/hooks/` que se dispara con un `git commit` inocente (ahora `ask`
    al editar `.git/`, pero no al escribirlo por Bash);
  - arrancar en modo bypass o rebajar los permisos con `.claude/settings.local.json`
    (ahora desactivado y en `ask`; del todo cerrado solo con los managed settings).

  Lo mismo vale para las reglas de `Edit` y `Read`: no frenan un `sed`, un `cat` ni un
  `node -e` por Bash. **El control duro llega en M0** con la cuenta de máquina y la
  aprobación obligatoria de CODEOWNERS (abajo), y **M0 va antes de usar los puestos
  `desarrollador` y `qa`**, que tienen Bash. Hasta entonces, el único puesto que se usa
  es el `revisor-seguridad`, que solo lee.

- **El `deny` de `gh ruleset` solo bloquea lecturas** (`gh ruleset list|view|check`); los
  rulesets se cambian con `gh api`, que pide confirmación. Se mantiene para que el agente
  no los consulte sin preguntar.
- **Límite de las reglas `Read`:** solo afectan a la herramienta de lectura de archivos.
  No impiden un `cat`, `grep` o `node -e` por Bash, ni que un script cargue el archivo.
  Son una red contra lecturas accidentales, no un control de acceso.
- **La protección de fondo** es que los secretos de desarrollo (`DEV_SEED_TOKEN`) son
  locales, se generan en cada máquina y no valen nada fuera de este CT: la ruta que los
  usa solo existe en el punto de entrada de desarrollo (ADR 0016) y solo habla con
  `localhost`. Los secretos de producción van con `wrangler secret put` y nunca están en
  el disco del repo (regla 8 de CLAUDE.md).
- **El ADR de proyecciones por modo de M3** pasa a ser el 0018.

## Cómo se comprueba

- `.claude/settings.json` está versionado: cualquier cambio de permisos pasa por un PR.
- **Comprobación manual en una sesión nueva:** Claude Code lee los ajustes del proyecto
  al arrancar la sesión. En una sesión nueva:
  - con `x/.dev.vars`, `x/.dev.vars.staging` y `x/.env.local` ficticios, la herramienta
    de lectura los deniega (también `x/.dev.vars.example`, porque no hay excepciones);
  - `gh pr merge`, `git push`, `gh pr create` y `pnpm add` piden confirmación, y
    `gh auth status` se deniega;
  - `pnpm install` a secas no pide confirmación (comprueba que el comodín final ` *`
    exige un argumento; si no, la pide y hay que ajustar la regla);
  - editar `CLAUDE.md` o `.claude/settings.json` pide confirmación;
  - `claude --dangerously-skip-permissions` no entra en modo bypass.
- Ruleset de `main` leído con la API el 2026-12-17 (solo lectura): `enforcement: active`,
  `bypass_actors: []` y reglas `pull_request`, `non_fast_forward`, `deletion`,
  `required_status_checks` y `code_scanning`. Hoy `required_approving_review_count: 0`;
  M0 lo sube a 1 con revisión de CODEOWNERS.

## Pendiente para M0: que GitHub impida fusionar sin el Director

Para que el control no dependa del cliente ni del texto de CLAUDE.md:

1. **Cuenta de máquina propia para el agente** (por ejemplo `javihub-bot`), con permiso
   de escritura en el repo y su propio token fine-grained. El agente deja de usar el
   token de Chito y GitHub distingue al autor del PR de quien lo aprueba.
2. **Ruleset de la rama principal con 1 aprobación obligatoria de CODEOWNERS** (Chito),
   con `CODEOWNERS` apuntando a Chito y la bypass list vacía. GitHub no deja que el autor
   de un PR lo apruebe, así que la cuenta del agente no puede fusionar sin la aprobación
   de Chito, use la vía que use.

Cuando esté hecho, este ADR se actualiza: el ruleset pasa a ser el control de fondo, y
`ask` y la regla escrita quedan como defensa en profundidad.
