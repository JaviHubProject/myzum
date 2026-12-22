# ADR 0017: Adopción del Modelo TIAG y permisos de los agentes

- **Estado:** Aceptada. M0 cerrado con la versión simple (ver "Cierre de M0" al final): no
  hay cuenta de máquina, y lo que este ADR dice de `javihub-bot`, la fase 2 y los
  `*-tras-M0.json` queda sustituido por esa sección.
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
- **El Director solo interviene en dos gates** (decisión del 2026-12-17): aprueba el plan
  de cada hito y aprueba cada PR en GitHub. Las antiguas "paradas obligatorias" dejan de
  interrumpirle: un hallazgo de seguridad se corrige y se vuelve a revisar, y queda
  explicado en el PR; una dependencia, regla, permiso, puesto o decisión fuera del plan
  va como propuesta en el PR o en el siguiente plan; con un presupuesto superado o un
  bloqueo, el Jefe para ese trabajo y deja una nota en el PR o en `docs/hitos/`. Las
  zonas de control solo se tocan si el plan aprobado las incluye para ese PR; el plan va
  en su propio PR (gate 1) y los encargos citan su versión de `main` con el commit
  (`<sha>:docs/hitos/<hito>-plan.md#L<n>`), para que añadir una línea a una copia local
  no autorice nada. Relajar un control va en un PR propio con solo el ADR y ese cambio.
  La excepción es un **indicio de compromiso** (refs ajenas movidas, hooks o config de
  git cambiados): el Jefe no ejecuta nada más, para el hito y avisa al Director.
- **Auditoría de cierre de hito:** la hace el `revisor-seguridad`, con contexto limpio,
  sobre el diff de todo el hito. El Auditor externo pasa a ser opcional: `/cerrar-hito`
  le deja un resumen de una página en `docs/hitos/<hito>-auditoria.md`.
- **Merge Gate.** El agente nunca aprueba PRs: `gh pr review --approve` (y `-a`) y
  `gh api` con `APPROVE` están en `deny`. Solo se fusiona con squash. Hasta cerrar M0,
  `gh pr merge` sigue en `ask` y el Jefe solo fusiona cuando Chito lo pide en el chat.
  Tras M0, al abrir cada PR el Jefe activa `gh pr merge --auto --squash`, y GitHub lo
  fusiona cuando Chito lo aprueba (CODEOWNERS) y los checks pasan; también fusiona con
  squash si Chito se lo pide en el chat. M0 activa "Allow auto-merge" y deja el squash
  como única forma de fusionar.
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
- **`gh auth`, `gh alias`, `gh extension` (y su alias `gh ext`), `gh ssh-key` y
  `gh gpg-key` en `deny`.** Con `gh auth token`, el token de Chito acabaría en el
  contexto del agente; un alias de `gh` o una extensión ejecutan cualquier subcomando con
  un texto que no coincide con las reglas; una clave SSH o GPG añadida daría acceso
  persistente a la cuenta.
- **`desarrollador` y `qa` denegados hasta cerrar M0** (`Agent(desarrollador)` y
  `Agent(qa)` en `deny`, sintaxis documentada en la página de permisos de Claude Code).
  Tienen Bash, y con Bash casi todas las reglas de abajo se esquivan.
- **Modo bypass desactivado:** `"disableBypassPermissionsMode": "disable"`. Sin él,
  arrancar con `--dangerously-skip-permissions` o en modo bypass quitaría todos los
  `ask`, incluido el de la fusión.
- **Los archivos de control piden confirmación al editarlos** (`ask` con reglas `Edit`,
  que valen para todas las herramientas que escriben archivos, también Write; una regla
  `Write(ruta)` no coincide con nada): `/.claude/settings*.json` (incluye
  `settings.local.json`, que no pasa por PR y tiene prioridad sobre `settings.json`),
  `/.claude/agents/**`, `/.claude/skills/**`, `/.claude/commands/**`, `/.mcp.json`,
  `/CLAUDE.md`, `/.github/**`, `/eslint.config.js`, todos los `package.json`,
  `/pnpm-workspace.yaml`, `/pnpm-lock.yaml`, `/.npmrc`,
  `/docs/security/managed-settings.json`, `/.git/**` (los hooks se comparten entre
  worktrees) y `~/.claude/settings.json`. Una ruta que empieza por `/` es relativa al
  origen de los settings (en el proyecto, el directorio de trabajo principal), así que no
  cubre las copias de `.claude/worktrees/`; para esas hay reglas propias (ver "Permisos
  en dos fases"). Lo compensa además la comprobación de rutas que el
  Jefe hace sobre cada rama de `qa` y del desarrollador (CLAUDE.md, "Cómo trabaja el
  Jefe", puntos 5 a 7), con `git diff --no-renames` para que un `git mv` no esconda el
  borrado de un archivo de control.
- **Publicar y añadir dependencias pide confirmación** (`ask`): `git push`,
  `gh pr create|comment|edit|review|close`, `gh repo`, `gh workflow`, `gh variable`,
  `gh release` (crea una etiqueta en remoto), `gh gist` (publica archivos), `gh issue`,
  `gh run`, `wrangler` (también con `npx` o `pnpm … wrangler`), `npx`, `pnpx`,
  `pnpm dlx`, `pnpm add|i|install|up|update|upgrade|dedupe|patch|patch-commit|link|create`
  (también tras `--filter` o `-F` en las formas habituales), `npm`, `yarn`, `bun`, `bunx`
  y `corepack`. El comodín final ` *` también coincide con la orden sin argumentos, así
  que `pnpm install` a secas también pregunta, y está bien: sin `--frozen-lockfile`, pnpm
  reescribe el lockfile si cambió algún `package.json`.
- **Push destructivo denegado en sus formas habituales:** además del push a `main`,
  `git push` con `--force`, `--force-with-lease`, `-f`, `+rama`, `--delete`, `-d` o
  `--mirror`. Hay formas que no coinciden (ver el riesgo residual); el ruleset solo
  protege `main`.
- **Managed settings del CT, en dos versiones:**
  - **Antes de M0:** [`docs/security/managed-settings.json`](../security/managed-settings.json),
    que Chito instala ya. Lleva `allowManagedHooksOnly`, `disableBypassPermissionsMode`,
    los `deny` de siempre, los `ask` de la fusión, de `gh api`, del push y de
    `gh pr create`, y los `ask` sobre los settings y `.git/`. Así la fusión tiene
    respaldo aunque alguien cambie el `settings.json` del proyecto (en cualquier ámbito,
    un `ask` gana a un `allow`).
  - **Tras M0:**
    [`docs/security/managed-settings-tras-M0.json`](../security/managed-settings-tras-M0.json),
    con `allowManagedHooksOnly`, `disableBypassPermissionsMode`, los `deny` de siempre y
    un solo `ask`: `git push` (decisión del Director del 2026-12-17; ver "Fase 2"). Se
    instala en la tarea final de M0, junto con la fase 2 del proyecto.

  Se instalan como root en `/etc/claude-code/managed-settings.json`
  (`install -o root -g root -m 644`); tienen prioridad sobre los settings del usuario y
  del proyecto, y ningún agente puede cambiarlos. Usan rutas absolutas
  (`//home/chito/myzum/…`) porque la documentación no dice a qué se ancla una ruta `/…`
  en los managed settings. Antes de instalar, Chito compara la copia del repo con la de
  `main` aprobada y con la instalada (`diff`), porque la copia de trabajo la puede editar
  un agente.

- **Excepciones a un `ask` autorizadas por el Director** (decisión del 2026-12-17, tras un
  encargo largo en el que el Director no podía atender cada aviso). Un `ask` solo se
  esquiva con una autorización explícita del Director, en un mensaje suyo y para ese
  encargo. Solo vale para editar archivos que no ejecutan código ni cambian permisos en
  el CT antes de la gate 2 (nunca `.git/**`, `.claude/settings*.json`,
  `~/.claude/settings.json`, `.claude/agents|skills|commands/`, `.mcp.json`,
  `pnpm-workspace.yaml`, `.npmrc` ni `.pnpmfile.cjs`, que no pasan por un PR o actúan
  antes de la gate 2), y nunca para fusionar, aprobar, hacer push o llamar a `gh api`, y no se extiende a encargos futuros. Cada edición hecha así se lista
  en la descripción del PR para revisarla en la gate 2. Un `deny` no se esquiva nunca. Es
  una relajación consciente del `ask`: el control que queda es la revisión de esas
  ediciones en la gate 2 y, tras M0, la aprobación obligatoria de CODEOWNERS. Para
  fusionar siguen haciendo falta las dos cosas: la petición del Director y la
  confirmación en el diálogo (hasta M0) o su aprobación en GitHub (tras M0).

## Permisos en dos fases

**Fase 1, hasta cerrar M0** (`.claude/settings.json` actual). Todo lo descrito arriba:
publicar, fusionar, añadir dependencias y editar zonas de control pide confirmación, y
`desarrollador` y `qa` están denegados. Desde ya:

- `defaultMode: acceptEdits`: las ediciones normales no preguntan; las reglas `ask` de
  `Edit` sobre zonas de control se mantienen.
- `allow` para el trabajo diario, por decisión del Director: `pnpm check|test|lint|typecheck`,
  `git status|diff|log|show|branch|switch|checkout|add|commit|stash|worktree` y
  `gh pr view|checks|diff|list`. **Consecuencia aceptada:** con `acceptEdits`, un test o
  `vitest.config.ts` se editan sin aviso y `pnpm test` los ejecuta sin aviso. Ese código
  puede leer el token de `gh` del disco y llamar a la API, o escribir
  `settings.local.json`. Es la misma clase de riesgo que Bash: residual hasta M0. Las
  copias de las zonas de control dentro de `.claude/worktrees/` sí piden confirmación al
  editarse (`.claude/`, `.github/`, `docs/security/` y, con `**/`, `CLAUDE.md`,
  `package.json`, `.mcp.json`, `eslint.config.js`, `pnpm-workspace.yaml`,
  `pnpm-lock.yaml` y `.npmrc`). Así, crear un worktree, editar allí un archivo de control,
  hacer commit y traerlo con `git checkout` ya no evita el aviso si el worktree está
  dentro de `.claude/worktrees/` (fuera de ahí sí lo evita: ver el riesgo residual).

**Fase 2, tras M0** (preparada en
[`docs/security/settings-tras-M0.json`](../security/settings-tras-M0.json) y
[`docs/security/managed-settings-tras-M0.json`](../security/managed-settings-tras-M0.json);
copiar la primera a `.claude/settings.json` e instalar la segunda como root es la tarea
final de M0). **Decisión del Director del 2026-12-17:** con la cuenta del bot y la
aprobación obligatoria de CODEOWNERS, el control de fondo es el servidor, y en el CT todo
es automático:

- `allow` de `Bash`, `Edit`, `WebFetch` y `WebSearch`. Las reglas `Edit` valen para todas
  las herramientas que escriben archivos, así que `Edit` cubre también Write. Entran ahí
  las dependencias (`pnpm add`, `pnpm install`…), `gh pr create` y la fusión automática
  con squash (`gh pr merge --auto --squash`). Desaparecen los `deny` de `desarrollador` y
  `qa`.
- `ask` solo en `git push`, en el proyecto y en el managed: el Director confirma cada
  `git push` escrito como tal (otras formas no preguntan; ver el riesgo aceptado).
- Los `deny` de siempre (lista de abajo), en el proyecto y en el managed. Un `deny` gana
  a cualquier `allow`, pero solo frena la orden escrita en la forma que coincide.
- **La Plan Gate sigue como parada de flujo:** no hay trabajo de producto sin un plan
  aprobado en `main` (gate 1), y los encargos citan su commit. Es una regla de CLAUDE.md,
  no un permiso del harness.

**Relajaciones respecto a las revisiones de la adopción, por decisión del Director.** No
las propone el Jefe; quedan escritas para la gate 2 y para el Auditor externo:

- **A2:** desaparecen los `ask` de `Edit` sobre las zonas de control, también sobre sus
  copias en `.claude/worktrees/`.
- **M1:** el managed de después de M0 ya no mantiene los `ask` de `gh pr merge`, `gh api`
  ni `gh pr create`, ni los de `.claude/settings*.json`, `.git/**` y
  `~/.claude/settings.json`; solo el de `git push`.
- **M2:** el Director nombró A2 y M1, pero "todo automático" deshace también M2. Dejan de
  preguntar las ediciones que actúan en el CT antes de la gate 2 (`.claude/settings*.json`,
  `.claude/agents|skills|commands/`, `.mcp.json`, `CLAUDE.md`, `pnpm-workspace.yaml`,
  `.npmrc`, `.pnpmfile.cjs`, `.git/**`) y las vías de publicación fuera del flujo de un PR
  (`gh api`, `gh release`, `gh issue`, `gh run`, `gh workflow`, `npx`, `curl`…).

**Qué sigue protegiendo en la fase 2:** el servidor (ruleset de `main` con 1 aprobación
de CODEOWNERS, sin bypass y solo squash; force push bloqueado en todas las ramas), el
alcance del token del bot (colaborador de un solo repo, sin `workflow` ni administración),
el managed (los `deny`, `disableBypassPermissionsMode`, `allowManagedHooksOnly` y el `ask`
del push, que ningún agente puede quitar, aunque solo frenan la forma literal) y la
revisión del Director en la gate 2. Los controles duros son los tres primeros: el
servidor, el alcance del token y que el CT no guarde credenciales de valor.

**Riesgo aceptado por el Director en la fase 2** (lo que el servidor no ve, porque no pasa
por `main`):

- con `Bash` en `allow`, los `deny` y el `ask` del push son barreras blandas: cualquier
  forma que no coincida se ejecuta sin aviso, cuando en la fase 1 preguntaba
  (`git -C . push`, `sh -c 'git push'`, `env gh auth token`, o `gh api` contra
  `git/refs` o `contents`, que crea commits en una rama sin `git push`);
- `Edit` a secas vale fuera del proyecto, en todo `$HOME` (`~/.bashrc`, `~/.gitconfig`,
  `~/.ssh/authorized_keys`, `~/.claude/`), igual que `Bash`. Un alias o un `PATH` en
  `~/.bashrc` capturaría la contraseña de `sudo` del Director y daría root, desde donde se
  reescribe el managed. Por eso las tareas de root (instalar el managed) se hacen sin
  pasar por la shell de `chito`: con `pct enter` desde el host de Proxmox o un login de
  root aparte, y con un clon limpio del repo;
- un agente cambia sin aviso, en el CT, los settings del proyecto o locales, los puestos,
  las skills, `CLAUDE.md` o `.git/hooks`, y el cambio actúa en la siguiente orden o
  sesión, antes de la gate 2. El managed pone el suelo, pero `env`, `statusLine` y
  `apiKeyHelper` de un settings local ejecutan código;
- una dependencia nueva, un cambio de `allowBuilds` o las opciones de pnpm del riesgo
  residual ejecutan scripts de instalación en el CT antes de la gate 2;
- con el token del bot, todo lo que el colaborador puede hacer sin pasar por `main`:
  comentarios, issues, releases y etiquetas, relanzar workflows, borrar ramas de trabajo.
  Un ruleset de etiquetas para las releases queda para M8;
- la exfiltración de `local/`, `.dev.vars` o del propio token del bot por `curl`,
  `WebFetch` o cualquier orden. Solo la limita que el CT no guarde credenciales de valor
  (lo comprueba M0) y que los secretos de desarrollo no valgan fuera del CT;
- la inyección de instrucciones por `WebFetch`, `WebSearch`, issues o PRs llega a un
  agente que ya no tiene avisos intermedios: CLAUDE.md las trata como datos, pero eso es
  texto, no un control;
- el push destructivo a ramas que no son `main` con formas que no coinciden con los
  `deny` (`-uf`, `:rama`): el ruleset de todas las ramas bloquea el force push, y el
  borrado de una rama de PR se recupera desde el propio PR.

**Siempre `deny`, en las dos fases y en los managed settings:** desplegar y crear,
borrar o tocar en remoto recursos de Cloudflare (`wrangler deploy|deployments|publish|
versions|rollback|secret|triggers|delete|login`, `wrangler … create|delete`, `--remote`), leer secretos, push a
`main` y push destructivo, aprobar PRs (`gh pr review --approve`), `gh auth`, `gh alias`,
`gh extension`, `gh ssh-key`, `gh gpg-key`, `claude`, el push con `--prune`, y crear repos
o forks y aceptar invitaciones con la cuenta del bot (`gh repo create|fork` y `gh api`
sobre `user/repos`, `forks`, `invitations`, `createRepository` o `repos/*/generate`; ver
el token del bot). Los `deny` de `wrangler` empiezan
por `*` para cubrir `npx`, `pnpm exec` y rutas como `node_modules/.bin/wrangler`; como
efecto secundario también deniegan un `grep` o un mensaje de commit que contenga esas
palabras. Los scripts de `package.json` que llaman a `wrangler` (`dev`, `build:check`
con `--dry-run`) no se ven afectados, porque la regla compara la orden escrita, no lo
que ejecuta el script.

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
  `wget`) y la regla escrita en CLAUDE.md. Esos avisos solo
  frenan órdenes escritas, no un script ni un test que llame a la API (ver el riesgo
  residual).
- **El `ask` es una barrera blanda, no un control de acceso: riesgo residual hasta
  M0.** Las reglas de Bash comparan el texto del comando, así que cualquier vía que no
  coincida con los patrones fusiona, publica o instala sin preguntar. No se intenta
  taparlas todas: se cierran en M0 con el control del servidor (cuenta de máquina y
  aprobación obligatoria de CODEOWNERS). Las que han encontrado las dos revisiones del
  `revisor-seguridad` (notas en `docs/hitos/adopcion-TIAG-notas.md`):
  - opciones antes del subcomando: `gh -R o/r pr merge`, `gh pr -R o/r merge`,
    `git -C . push -f`, `git -c … push`;
  - opciones combinadas o equivalentes: `git push -uf origin x` (solo pregunta),
    `git push --prune origin 'refs/heads/*:refs/heads/*'` (borra ramas remotas);
  - envoltorios que el harness no quita (`env gh …`; sí quita `timeout`, `time`, `nice`,
    `nohup`, `stdbuf`, `command` y `builtin`) y rutas absolutas (`/usr/bin/gh …`,
    `node_modules/.bin/wrangler deploy`);
  - `bash -c '…'`, `sh -c '…'`, o un script escrito con Write y ejecutado después;
  - `pnpm run <script>` o cualquier script del repo que llame a `gh`, `git push` o
    `wrangler`;
  - un cliente HTTP en `node -e` con el token de `gh`, que sigue en el disco del CT y se
    lee por Bash;
  - un hook de `.git/hooks/` que se dispara con un `git commit` inocente (`ask` al
    editarlo con Edit, pero no al escribirlo por Bash);
  - escribir por Bash `.claude/settings.local.json` o `~/.claude/settings.json` con hooks,
    `env` (p. ej. `NODE_OPTIONS=--require …`), `statusLine` o `apiKeyHelper`, que ejecutan
    código en la siguiente sesión. `allowManagedHooksOnly` cierra los hooks cuando el
    managed está instalado; `env`, `statusLine` y `apiKeyHelper` no tienen un cierre
    documentado, así que Chito revisa esos dos archivos antes de abrir una sesión nueva;
  - un worktree fuera de `.claude/worktrees/` (`git worktree` está en `allow`): se edita
    allí un archivo de control, se hace commit y se trae con `git checkout <rama> --
<ruta>`; y zonas de control sin `ask` (`tools/repo-checks/`, `docs/adr/`,
    `docs/hitos/*-plan.md`, `LICENSE`, `SECURITY.md`, `THREAT_MODEL.md`,
    `assets/brand/`), que solo protege la revisión y, tras M0, CODEOWNERS;
  - opciones de pnpm que cambian su configuración desde la orden, en una orden que está
    en `allow` en la fase 2 (`pnpm add --allow-build=<pkg>`,
    `--dangerously-allow-all-builds`, `--config.<clave>=…`, `--minimum-release-age=0`):
    pnpm escribe el archivo por su cuenta y la regla `Edit` no lo ve. No comprobado en
    pnpm 12; la regla `Edit` de `pnpm-workspace.yaml` no basta para garantizar que una
    dependencia nueva no ejecute scripts;
  - `claude -p --dangerously-skip-permissions` lanzado desde fuera del repo, donde no se
    cargan los settings del proyecto: lo cierra `disableBypassPermissionsMode` del
    managed, una vez instalado.

  Lo mismo vale para las reglas de `Edit` y `Read`: no frenan un `sed`, un `cat` ni un
  `node -e` por Bash. Y el Jefe tiene el mismo Bash que los puestos y es quien lee
  issues, PRs y salidas de herramientas: denegar `desarrollador` y `qa` reduce la
  superficie, pero no cierra el riesgo. **El control duro llega en M0**, y **M0 va antes
  de usar los puestos `desarrollador` y `qa`**.

- **El historial del PR #23 conserva el prefijo del token de Chito** en un commit
  anterior. No se reescribe: el PR se fusiona con squash (M0 deja el squash como única
  forma de fusionar) y el token se revoca en M0.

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
- **Comprobación manual en una sesión nueva** (Claude Code recarga los settings en
  caliente, pero una sesión nueva es la prueba limpia):
  - con `x/.dev.vars`, `x/.dev.vars.staging` y `x/.env.local` ficticios, la herramienta
    de lectura los deniega (también `x/.dev.vars.example`, porque no hay excepciones);
  - `gh pr merge`, `git push`, `gh pr create`, `gh gist list`, `pnpm add` y `pnpm install`
    piden confirmación, y `gh auth status` se deniega;
  - pedir el subagente `desarrollador` o `qa` se deniega;
  - editar `CLAUDE.md` o `.claude/settings.json`, y crear `.claude/settings.local.json`
    con Write, piden confirmación;
  - `claude --dangerously-skip-permissions` no entra en modo bypass.
- Ruleset de `main` leído con la API el 2026-12-17 (solo lectura): `enforcement: active`,
  `bypass_actors: []` y reglas `pull_request`, `non_fast_forward`, `deletion`,
  `required_status_checks` y `code_scanning`. Hoy `required_approving_review_count: 0`;
  M0 lo sube a 1 con revisión de CODEOWNERS.

## Pendiente para M0: que GitHub impida fusionar sin el Director

Para que el control no dependa del cliente ni del texto de CLAUDE.md:

1. **Cuenta de máquina propia para el agente** (`javihub-bot`), colaboradora del repo,
   con su propio token. El agente deja de usar el token de Chito y GitHub distingue al
   autor del PR de quien lo aprueba. En un repo personal no se elige rol: el colaborador
   tiene escritura (push, PRs, fusionar si el ruleset lo permite) y nada de
   administración (ni ajustes, ni rulesets, ni webhooks, ni deploy keys).

   **Token classic, no fine-grained** (decisión del Director del 2026-12-17): un token
   fine-grained no llega a un repo personal de otra cuenta en el que el bot solo es
   colaborador.

   - **Scopes:** `repo`. Nunca `workflow`: sin él, GitHub rechaza cualquier push del bot
     que cree o cambie `.github/workflows/`, así que el bot no puede tocar la CI ni con un
     PR (esos cambios los sube Chito). Tampoco `gist`, `delete_repo`, `admin:*` ni
     `write:packages`. `gh auth login --with-token` exige además `read:org` (lo comprueba
     `HasMinimumScopes` en `pkg/cmd/auth/shared/oauth_scopes.go` de `gh`; `gist`, que cita
     la ayuda, no se exige). `read:org` solo lee la pertenencia a organizaciones y el bot
     no pertenece a ninguna. Si se prefiere `repo` a secas, el token se le da a `gh` por
     `GH_TOKEN` en lugar de `gh auth login` (decisión D1 del plan de M0).
   - **Caducidad:** 90 días. Renovarlo es tarea del Director; GitHub avisa por correo.
   - **Lo que cambia frente al fine-grained:** un token classic no se limita a un repo,
     llega a todo lo que llega la cuenta. Por eso el bot es colaborador **solo** de
     `myzum` y de ninguna organización. Además, `repo` deja crear repos y forks en la
     cuenta del bot: `gh repo create`, `gh repo fork` y `gh api` sobre `user/repos` y
     `forks` (y `invitations`, `createRepository` y `repos/*/generate`) van a `deny` en todas
     las fases. Por `curl` con el token sigue siendo posible (riesgo residual).
   - **Otros riesgos del scope `repo`**, dentro de lo que permite el rol de colaborador:
     - incluye `repo:status`: el bot puede publicar commit statuses. Hoy no satisfacen los
       checks obligatorios porque el ruleset los ata a GitHub Actions (`integration_id`);
       esa fuente **no se cambia nunca** a "any source";
     - incluye `security_events`: hay que comprobar si un colaborador puede descartar
       alertas de CodeQL, lo que esquivaría la regla `code_scanning` del ruleset (pendiente
       de M0, ver el plan);
     - incluye `repo:invite`: el bot podría aceptar invitaciones a otros repos (cubierto
       por el `deny` de `invitations`, solo en su forma literal);
     - el bot puede resolver conversaciones, y el ruleset exige
       `required_review_thread_resolution`: una conversación resuelta por el bot la
       revisa el Director antes de aprobar;
     - el token se guarda en claro en `~/.config/gh/hosts.yml` (el CT no tiene keyring) y
       cualquier orden de Bash lo lee.
   - **Cambios en `.github/workflows/`:** el bot no puede subirlos, y un PR de Chito no se
     puede fusionar con el ruleset, porque Chito es el único code owner y no puede
     aprobar su propio PR. La salida la decide el Director en el plan de M0 (D6).

2. **Ruleset de la rama principal con 1 aprobación obligatoria de CODEOWNERS** (Chito),
   con `CODEOWNERS` apuntando a Chito y la bypass list vacía. GitHub no deja que el autor
   de un PR lo apruebe, así que la cuenta del agente no puede fusionar sin la aprobación
   de Chito, use la vía que use.

Cuando esté hecho, este ADR se actualiza: el ruleset pasa a ser el control de fondo, y
`ask` y la regla escrita quedan como defensa en profundidad.

## Cierre de M0: sin cuenta de máquina (decisión del Director, 2026-12-17)

**Decisión.** No se crea la cuenta `javihub-bot`. El Director la descarta por
coste/beneficio en un proyecto personal. El agente sigue usando la cuenta y el token de
Chito, que no se revoca. Se cancelan las tandas W1, U1 y R1 del plan de M0, y M0 se cierra
con esta versión simple. En una empresa, la cuenta de máquina sería **obligatoria**.

**Permisos** (`.claude/settings.json` y
[`docs/security/managed-settings.json`](../security/managed-settings.json)):

- `allow` de `Bash`, `Edit`, `Write`, `WebFetch` y `WebSearch`, con
  `defaultMode: acceptEdits`;
- `ask` solo en `git push`, `gh pr merge` y `gh api *merge*`. Esta última es la vía
  alternativa a `gh pr merge` y la añade el Jefe;
- los `deny` de siempre:
  - Cloudflare;
  - lectura de secretos;
  - push a `main`, force push, `--delete`, `--mirror` y `--prune`;
  - `gh auth|alias|extension|ssh-key|gpg-key|secret|ruleset`;
  - `gh repo create|edit|delete|fork` y sus equivalentes con `gh api`;
  - aprobar PRs;
  - `claude`.
- Dejan de estar denegados los puestos `desarrollador` y `qa`.

`docs/security/settings-tras-M0.json` y `managed-settings-tras-M0.json` quedan obsoletos y
no se instalan.

**Riesgo aceptado por el Director:**

- el agente actúa con la cuenta de Chito: GitHub no distingue sus PRs, comentarios ni
  pushes de los de Chito;
- **la fusión depende del `ask` del cliente** y de la regla escrita en CLAUDE.md. El
  `ask` solo frena la orden escrita en su forma literal. Cualquier vía que no coincida
  (`bash -c`, un script, `node -e` con el token del disco, `gh -R … pr merge`) fusiona
  sin preguntar, y con `Bash` en `allow` esas vías no piden confirmación;
- todo lo demás del "Riesgo aceptado por el Director en la fase 2" de arriba, que ahora
  vale con el token de Chito en lugar del bot. Ese token llega a todo lo que llega su
  cuenta, no solo a este repo.

**Lo que sigue siendo un control duro:** el ruleset de `main` en el servidor. Exige PR y
los checks de CI y CodeQL, y prohíbe el push directo, el force push y el borrado, se
lance como se lance la orden. No exige aprobación, porque Chito no puede aprobar sus
propios PRs. El managed instalado como root mantiene los `deny`, los `ask`,
`disableBypassPermissionsMode` y `allowManagedHooksOnly`.

**Decisiones del plan de M0 que quedan sin efecto:** D1, D2, D4 (en su parte del bot; los
`deny` se mantienen), D5 y D6. CODEOWNERS ampliado, ADR 0019–0023 y los arreglos de
documentación pasan a un plan posterior.

## TIAG 2: proceso proporcional (propuesta, 2026-12-22)

Adoptar TIAG costó cinco PRs (#23 a #27) y cuatro rondas de revisión, sin nada que ver. Se
ajusta el proceso al nivel personal del proyecto. **Relaja controles**, y por eso va en su
propio PR:

| Antes                                                                          | Ahora                                                              | Por qué es aceptable                                                                                                                   |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `revisor-seguridad` en todos los PRs y sin límite de rondas                    | Solo en PRs sensibles, dos rondas, y siempre en el cierre del hito | La CI corre en todos los PRs y nada se despliega antes de la auditoría de cierre                                                       |
| El encargo cita el commit y la línea del plan que autoriza una zona de control | Basta con que el plan de `main` la incluya para ese PR             | El Jefe comprueba las rutas con `--no-renames` y el Director ve el diff en la gate 2                                                   |
| Foto de refs, config y hooks antes y después de `qa`                           | Se retira                                                          | `qa` y el Jefe comparten usuario y máquina: la foto no frenaba a un agente comprometido. Un indicio de compromiso sigue parándolo todo |
| Un modelo heredado para todos                                                  | Modelo, esfuerzo y tope de turnos por puesto                       | El tope limita también el daño de un agente en bucle                                                                                   |

**Riesgo aceptado:** un fallo de seguridad en un PR mal marcado como no sensible puede
llegar a `main` y vivir allí hasta el cierre del hito. No llega a producción.

**Se revisa** si entra otra persona en el repo, si hay usuarios reales o si una auditoría
de cierre encuentra algo alto que un revisor por PR habría visto.
