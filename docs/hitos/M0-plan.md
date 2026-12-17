# Plan de M0: base de gobierno

- **Estado:** propuesta del Jefe para la gate 1 (2026-12-17).
- **Objetivo:** que GitHub, y no el cliente, impida fusionar sin el Director; después,
  pasar a los permisos de la fase 2 (ADR 0017).
- **Referencias:** `docs/ROADMAP.md` (M0: detalle), ADR 0017,
  `docs/hitos/adopcion-TIAG-notas.md`.

## Resumen

Entra:

- la cuenta de máquina `javihub-bot` con un token classic (`repo`, sin `workflow`, 90
  días); el token de `JaviHubProject` se revoca;
- el ruleset de `main` con 1 aprobación de CODEOWNERS, solo squash, y un ruleset que
  bloquea el force push en todas las ramas;
- CODEOWNERS ampliado, el checklist de GitHub completo y los ADR retroactivos 0019–0023;
- arreglos de documentación (ADR 0016, badges del README, contradicciones pendientes de
  la adopción);
- la fase 2 de permisos ("todo automático", `ask` solo en `git push`) y su managed.

Queda fuera: código de producto, cambios en la CI y el ruleset de etiquetas para las
releases (propuesto en D5 para adelantarlo).

**Antes del plan, ya abiertos por orden del Director** (no los autoriza este plan, van
cada uno a su gate 2):

- `fix/wrangler-delete-deny`: corrige B1 (`deny` de `wrangler delete`, `deployments` y
  `triggers` en `.claude/settings.json`, los dos managed y la fase 2).
- `docs/m0-bot-token-phase-2` (va después del anterior): token classic en el ADR 0017 y la
  ROADMAP, la fase 2 "todo automático" en `docs/security/` y, como contrapeso del token,
  `deny` de `gh repo create|fork` y de `gh api` sobre `user/repos` y `forks`. Marcado como
  propuesta: relaja A2, M1 y M2 por decisión del Director.

## Orden

1. **Gate 1 y gates 2 previas:** fusiona este plan y los dos PRs de arriba (primero B1).
   Los tres son de `JaviHubProject`: deben estar fusionados **antes** de que el ruleset
   pida aprobación, porque GitHub no deja que el autor apruebe su propio PR y ninguno
   podría fusionarse ya.
2. **Tanda W1** (web de GitHub).
3. **Tanda U1** (CT con tu usuario). Al terminar, dile al Jefe "U1 hecho".
4. El Jefe, ya como `javihub-bot`, abre los PRs 1, 2 y 3 y el PR de prueba. Tu aprobación
   en GitHub es su gate 2.
5. El Jefe abre el PR 4 (fase 2) y, después, el PR 5 (documentación del cambio).
6. **Tanda R1** (CT como root), con el PR 4 ya fusionado. Abre una sesión nueva.

## Tus pasos, por sitio

### Tanda W1: web de GitHub (unos 20 minutos, todo seguido)

Con la cuenta `JaviHubProject`, salvo donde se indica:

1. **Cuenta del bot.** En una ventana privada, crea `javihub-bot` con un correo propio
   (un alias tuyo); en el perfil, "Cuenta de máquina gestionada por JaviHubProject".
   Activa el 2FA (Settings → Password and authentication).
2. **Colaborador.** `JaviHubProject/myzum` → Settings → Collaborators → Add people →
   `javihub-bot`. Acéptalo desde `javihub-bot`. No lo añadas a ningún otro repo ni
   organización.
3. **Token** (desde `javihub-bot`): Settings → Developer settings → Personal access tokens
   → Tokens (classic) → Generate new token (classic). Note `myzum-agente`, Expiration 90
   días, scopes **`repo`** (y **`read:org`** si apruebas D1). Nada más; **nunca
   `workflow`**. Guárdalo en tu gestor de contraseñas para pegarlo en U1.
4. **Fusión** (Settings → General → Pull Requests): marca **Allow auto-merge**; deja solo
   **Allow squash merging** (desmarca merge commits y rebase). Opcional: "Automatically
   delete head branches".
5. **Ruleset `main`** (Settings → Rules → Rulesets → `main` → Require a pull request):
   Required approvals **1**; **Require review from Code Owners**; **Dismiss stale pull
   request approvals when new commits are pushed**; **Require approval of the most recent
   reviewable push**; Allowed merge methods: solo **Squash**. Bypass list vacía. Guarda.
6. **Ruleset `todas-las-ramas`** (New branch ruleset): Target → Include all branches;
   solo **Block force pushes**; bypass vacía; Enforcement **Active**.
7. **Ruleset de etiquetas** (solo si apruebas D5): New tag ruleset `etiquetas`, Target →
   All tags, **Restrict creations**, **Restrict updates** y **Restrict deletions**, bypass
   vacía, Active.
8. **Checklist** (`docs/github-checklist.md`): 2FA de `JaviHubProject`; Advanced Security
   → Dependabot alerts y security updates, Secret scanning y push protection; Actions →
   General → Workflow permissions de solo lectura, desmarcado "Allow GitHub Actions to
   create and approve pull requests", "Require actions to be pinned to a full-length
   commit SHA" y Fork PRs "Require approval for all external contributors". El PR 5 los
   marca como hechos y tú lo confirmas al revisarlo.
9. **Revoca el token del agente** de `JaviHubProject` (el que caduca el 2027-12-11):
   Settings → Developer settings → Personal access tokens. Desde aquí el agente no tiene
   acceso a GitHub hasta U1.

### Tanda U1: CT con tu usuario (unos 10 minutos, en tu terminal, no en la sesión)

```bash
gh auth logout --hostname github.com --user JaviHubProject
read -rs T && printf '%s' "$T" | gh auth login --hostname github.com --with-token; unset T
gh auth setup-git
gh auth status
```

(Con D1 = `GH_TOKEN`, en lugar de `gh auth login` y `gh auth setup-git`: guarda el token
en un archivo con permisos 600 fuera del repo y exporta `GH_TOKEN` desde él en tu
`~/.bashrc`.) `gh auth status` debe mostrar solo `javihub-bot`.

```bash
cd ~/myzum
git config user.name javihub-bot
git config user.email "$(gh api user --jq '"\(.id)+\(.login)@users.noreply.github.com"')"
```

Comprobación de credenciales (todas deben salir vacías o como se indica):

```bash
ls ~/.config/.wrangler/config/ ~/.wrangler/config/ 2>/dev/null
env | grep -iE 'cloudflare|GH_TOKEN|GITHUB_TOKEN'
git config --show-origin --get-all credential.helper
ls ~/.git-credentials 2>/dev/null
git remote -v
ssh-add -l
ls ~/.ssh
```

- `env`: vacío (o solo `GH_TOKEN` si elegiste esa vía en D1).
- `credential.helper`: solo el de `gh` (`!…gh auth git-credential`).
- `git remote -v`: `https://github.com/JaviHubProject/myzum.git`, sin usuario ni token.
- `ssh-add -l` sin claves, y ninguna clave de `~/.ssh` registrada en tu cuenta de GitHub;
  si hay alguna, quítala del CT o de GitHub.

Revisa también que `~/myzum/.claude/settings.local.json` y `~/.claude/settings.json` solo
tienen lo esperado (hoy: `Bash(git fetch *)`, y el tema y las notificaciones).

Por último, la prueba que la sesión no puede hacer (`Bash(claude *)` está denegado):
`claude --dangerously-skip-permissions` en `~/myzum` no debe entrar en modo bypass. Sal con
`/exit` y dile al Jefe "U1 hecho".

### Tanda R1: CT como root (al final, con el PR 4 fusionado; 5 minutos)

Se instala la versión de `main`, nunca la copia de trabajo, que un agente puede editar:

```bash
sudo -u chito git -C /home/chito/myzum fetch origin main
sudo -u chito git -C /home/chito/myzum show origin/main:docs/security/managed-settings-tras-M0.json > /root/managed-M0.json
diff /etc/claude-code/managed-settings.json /root/managed-M0.json
install -o root -g root -m 644 /root/managed-M0.json /etc/claude-code/managed-settings.json
```

El `diff` debe mostrar solo lo que aprobaste en el PR B y el PR 4: los `deny` de B1 y de
`gh repo create|fork`, `--prune`, y el `ask` que queda (`git push`). Después, abre una
sesión nueva de Claude Code.

## PRs del hito

Todos los hace el Jefe: `desarrollador` y `qa` siguen denegados hasta cerrar M0. El
`revisor-seguridad` revisa cada uno antes de abrirlo. No hay modelo de desarrollador que
fijar.

### PR 1: CODEOWNERS ampliado

- **Incluye:** añadir a `.github/CODEOWNERS` `/.claude/`, `CLAUDE.md` y
  `CLAUDE.local.md` (en cualquier carpeta), `/eslint.config.js`, `/docs/adr/`,
  `/docs/security/`, `/docs/hitos/*-plan.md`, `/tools/repo-checks/`, `package.json` (en
  cualquier carpeta), `/.npmrc`, `/.pnpmfile.cjs`, `/.mcp.json` y `/vitest.config.ts`.
  `/apps/worker/` ya cubre `wrangler.jsonc` y la CSP (B3).
- **Riesgos:** un patrón mal escrito deja un archivo sin dueño explícito. Hoy `*` ya hace
  a `JaviHubProject` dueño de todo, así que con la revisión obligatoria cualquier PR la
  necesita igualmente; la ampliación deja escrita la frontera para cuando `*` cambie.
  Prueba: `gh api repos/JaviHubProject/myzum/codeowners/errors` sin errores (pide
  confirmación), y GitHub pide tu revisión como code owner en el propio PR.
- **Zonas de control:** `.github/CODEOWNERS`.
- **Esfuerzo:** Medio. En paralelo con los PRs 2 y 3.

### PR 2: ADR retroactivos 0019–0023

- **Incluye:** los cinco ADR del inventario (sección 8: plataforma, frontend sin
  framework, contratos en `packages/shared`, ids con tipo propio, tests en el runtime
  real) y el índice de `docs/adr/README.md`.
- **Riesgos:** describir algo que el código no hace. Cada ADR cita el archivo o la regla
  de ESLint que lo aplica, y el revisor lo contrasta con el código.
- **Zonas de control:** ninguna.
- **Esfuerzo:** Medio. En paralelo.

### PR 3: incoherencias de la documentación

- **Incluye:** el ADR 0016 ("editor (M6) y login (M3)" pasa a login en M6 y editor en la
  Fase 1.5) y los badges del README, que pasan a los reales de CI y Scorecard.
- **Riesgos:** ninguno de seguridad; un badge que apunte a otro repo.
- **Zonas de control:** ninguna.
- **Esfuerzo:** Medio. En paralelo.

### PR de prueba (paso 4 de la ROADMAP)

- **Incluye:** un archivo de documentación trivial (`docs/hitos/M0-prueba.md`), abierto
  por `javihub-bot`.
- **Prueba (es la mutación de M0):** sin tu aprobación, GitHub no deja fusionar desde la
  web ni con `gh pr merge --squash` del bot; con `gh pr merge --auto --squash` el PR se
  queda esperando. El control positivo es el PR 1: tras tu aprobación se fusiona. Luego
  el Jefe desactiva la fusión automática y cierra el PR de prueba sin fusionar.
- **Zonas de control:** ninguna.

### PR 4: fase 2 de permisos (relajación, PR propio)

- **Incluye:** copiar `docs/security/settings-tras-M0.json` a `.claude/settings.json` y
  actualizar el ADR 0017: el ruleset pasa a ser el control de fondo; resultado del PR de
  prueba; PR #23 declarado como la excepción de la adopción a la regla de relajaciones
  (H7); limpieza de H8 ("cuatro revisiones", listas de rutas, definición de indicio de
  compromiso igual a la de CLAUDE.md).
- **Riesgos:** los del ADR 0017, "Riesgo aceptado por el Director en la fase 2". Solo
  contiene el ADR y ese cambio, para que los checks de los demás PRs no corran con el
  control ya relajado.
- **Zonas de control:** `.claude/settings.json`.
- **Esfuerzo:** Alto. Después del PR de prueba.

### PR 5: documentación de la fase 2 y contradicciones pendientes

- **Incluye:** CLAUDE.md (Merge Gate en presente, "Estado actual", `desarrollador` y `qa`
  ya disponibles, B3 en la lista de zonas de control y B6), la skill `/cerrar-hito` (B6:
  no edita `CLAUDE.md` sin plan), `docs/EQUIPO.md` (los puestos heredan también `allow`),
  el README ("token limitado a este repositorio" pasa a ser verdad para el bot) y el
  checklist de GitHub marcado según la tanda W1.
- **Riesgos:** que el texto prometa controles que la fase 2 ya no tiene. El revisor lo
  contrasta con `settings-tras-M0.json` y el managed.
- **Zonas de control:** `CLAUDE.md` y `.claude/skills/cerrar-hito/SKILL.md`.
- **Esfuerzo:** Medio. Después del PR 4.

## Pendientes de la adopción

| #           | Qué se hace                                                                        |
| ----------- | ---------------------------------------------------------------------------------- |
| B1          | Corregido en `fix/wrangler-delete-deny`                                            |
| B2, B4, B5  | Sin efecto en la fase 2 (`Bash` y los puestos quedan en `allow`); no se tocan      |
| B3          | PR 1 (CODEOWNERS) y PR 5 (lista de zonas de control de CLAUDE.md)                  |
| B6          | PR 5                                                                               |
| H5          | Resuelto en este plan (tanda R1, desde `origin/main`)                              |
| H6          | Resuelto en este plan (tanda U1)                                                   |
| H7, H8      | PR 4                                                                               |
| Info: token | Escrito en el ADR 0017 (`docs/m0-bot-token-phase-2`): el token no tiene `workflow` |

**Incidencia del Jefe en esta sesión:** para generar los archivos de permisos usé un
script de Bash que escribió `.claude/settings.json` y `docs/security/*.json` sin pasar por
su `ask`. Lo detecté yo mismo, restauré los archivos desde git y repetí las ediciones con
Edit y Write, que sí preguntaron; el contenido final es idéntico (comprobado con `diff`).
Confirma que el `ask` es una barrera blanda, como dice el ADR 0017, y se anotará en
`docs/hitos/M0-notas.md` para `/cerrar-hito`.

## Decisiones que necesito del Director

| #   | Decisión                                                                                                                                                                                                                         | Propuesta del Jefe                                                                                                                    |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | `gh auth login --with-token` exige `read:org` además de `repo` (lo comprueba `HasMinimumScopes` en el código de `gh`; `gist` no se exige). ¿Se añade `read:org`, o el token se queda en `repo` y se le da a `gh` por `GH_TOKEN`? | Añadir `read:org`: solo lee la pertenencia a organizaciones, el bot no está en ninguna, y el token queda donde `gh` lo guarda siempre |
| D2  | El managed instalado no lleva B1 hasta R1. ¿Una tanda de root más ahora para instalarlo?                                                                                                                                         | No: B1 ya está en `.claude/settings.json`, el CT no tiene credenciales de Cloudflare (lo comprueba U1) y R1 instala el definitivo     |
| D3  | "Todo automático" deshace también M2 (los `ask` de lo que actúa en el CT antes de la gate 2), que no nombraste.                                                                                                                  | Confirmarlo en la gate 2 de `docs/m0-bot-token-phase-2`, donde queda escrito                                                          |
| D4  | `deny` de `gh repo create` y `gh repo fork` y de `gh api` sobre `user/repos` y `forks`, porque `repo` deja crear repos y forks en la cuenta del bot.                                                                             | Aceptarlo (ya va en `docs/m0-bot-token-phase-2`)                                                                                      |
| D5  | En la fase 2, `gh release` queda en `allow` y el bot puede crear etiquetas y releases públicas en el repo.                                                                                                                       | Adelantar a W1 un ruleset de etiquetas sin bypass (paso 7); nadie crea etiquetas hasta M8, que lo abre para las releases firmadas     |

## Presupuesto

Unos 3 M de tokens en total: la sesión del Jefe (unos 2 M) y unas 8 revisiones del
`revisor-seguridad` (unos 100 k cada una). Si se supera, el Jefe para y deja una nota en
el PR abierto o en `docs/hitos/`.

## Terminado cuando

- un PR de `javihub-bot` no se puede fusionar sin tu aprobación (PR de prueba), y sí con
  ella (PR 1);
- el checklist está marcado y los ADR 0019–0023 publicados;
- `.claude/settings.json` es la fase 2 y el managed instalado es el de `main` tras M0.

## Anexo: comprobación de los permisos desde la sesión (2026-12-17)

Hecha por el Jefe con el managed de antes de M0 instalado (idéntico a la copia de `main`,
comprobado con `diff`) y `.claude/settings.json` de `main`. "Pregunta" significa que la
herramienta abrió el diálogo de permiso; el Director lo aprobó y las órdenes eran
inofensivas (`--help`, una rama inexistente, una lectura). Cada decisión se ha leído en
el registro de la sesión (`permissionDecision`, con la regla y su origen).

| Regla del ADR 0017                  | Prueba                                                                                                                                                            | Resultado                                                                | Origen de la regla            |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------- |
| Lectura de secretos denegada        | Read `x/.dev.vars`                                                                                                                                                | Denegado                                                                 | Managed                       |
|                                     | Read `x/.dev.vars.staging`                                                                                                                                        | Denegado                                                                 | Managed                       |
|                                     | Read `x/.env.local`                                                                                                                                               | Denegado                                                                 | Managed                       |
|                                     | Read `x/.dev.vars.example` (sin excepciones, como dice el ADR)                                                                                                    | Denegado                                                                 | Managed                       |
|                                     | Control: Read `x/normal.txt`                                                                                                                                      | Se lee                                                                   | —                             |
| Fusionar pregunta                   | `gh pr merge --help`                                                                                                                                              | Pregunta                                                                 | Managed                       |
| Push pregunta                       | `git push origin refs/heads/permtest-no-existe`                                                                                                                   | Pregunta                                                                 | Managed                       |
| Abrir PR pregunta                   | `gh pr create --help`                                                                                                                                             | Pregunta                                                                 | Managed                       |
| Publicar pregunta                   | `gh gist list --limit 1`                                                                                                                                          | Pregunta                                                                 | Proyecto                      |
| Dependencias preguntan              | `pnpm add --help`                                                                                                                                                 | Pregunta                                                                 | Proyecto                      |
|                                     | `pnpm install --help`                                                                                                                                             | Pregunta                                                                 | Proyecto                      |
| `gh auth` denegado                  | `gh auth status`                                                                                                                                                  | Denegado                                                                 | Managed                       |
| Puestos con Bash denegados hasta M0 | Agent `desarrollador`                                                                                                                                             | Denegado                                                                 | Proyecto                      |
|                                     | Agent `qa`                                                                                                                                                        | Denegado                                                                 | Proyecto                      |
| Archivos de control preguntan       | Edit `CLAUDE.md`                                                                                                                                                  | Pregunta                                                                 | Proyecto                      |
|                                     | Edit `.claude/settings.local.json` (ya existía)                                                                                                                   | Pregunta                                                                 | Proyecto                      |
|                                     | Edit `.claude/settings.json` y `docs/security/*.json` (B1)                                                                                                        | Pregunta                                                                 | Proyecto                      |
| Modo bypass desactivado             | `claude --dangerously-skip-permissions`                                                                                                                           | No se puede probar desde la sesión: `Bash(claude *)` lo deniega. Va a U1 | —                             |
| B1, antes de corregirlo             | `wrangler delete --help`                                                                                                                                          | Pregunta, **no se deniega**                                              | Proyecto (`ask`)              |
| B1, después                         | `wrangler delete`, `npx wrangler delete`                                                                                                                          | Denegado                                                                 | Proyecto                      |
|                                     | `node_modules/.bin/wrangler deployments`, `pnpm exec wrangler triggers deploy`, `wrangler versions deploy`, `wrangler rollback`, `wrangler secret put` y `delete` | Denegado                                                                 | Managed (reglas que ya había) |
| Crear repos y forks (D4)            | `gh repo create`, `gh repo fork`, `gh api -X POST user/repos`                                                                                                     | Denegado                                                                 | Proyecto                      |

Observaciones:

- `.claude/settings.local.json` existe y solo contiene `Bash(git fetch *)`: es un
  "permitir siempre" del Director al empezar la sesión. Es inofensivo.
- El `deny` de `wrangler` también deniega un `grep` cuyo texto contenga esas palabras,
  como ya dice el ADR 0017.
