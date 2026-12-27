# Hoja de ruta

<!-- Propuesta por el Jefe con /adoptar y aprobada por el Director el 2026-12-17. -->

| Hito | Objetivo                                                                                           | Entra                                                                                                                                                                                                                                                                                                                                                                                                                        | Queda fuera                                                                            | Terminado cuando                                                                                                                                                         | Estado                                                               |
| ---- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| M0   | Base de gobierno: que GitHub, y no el cliente, impida fusionar sin el Director                     | En este orden: CODEOWNERS ampliado a `.claude/`, `CLAUDE.md`, `eslint.config.js`, `docs/adr/` y `tools/repo-checks/` → cuenta de máquina `javihub-bot` con su token → ruleset con 1 aprobación de CODEOWNERS. Además: checklist de GitHub completo; ADR retroactivos 0019–0023; arreglar las incoherencias de la documentación (ADR 0016 frente a la hoja de ruta, badges del README); actualizar el ADR 0017. Detalle abajo | Código de producto; cambios en la CI (ya está completa) salvo lo que pida el checklist | Un PR de `javihub-bot` no se puede fusionar sin la aprobación del Director (probado con un PR de prueba); checklist marcado; ADR publicados                              | Cerrado (versión simple, sin cuenta de máquina; ADR 0017)            |
| M4a  | El front que se puede ver: ciudad y tarjetas, oficina web-app y zoom continuo con datos de ejemplo | `apps/web` con Vite, lobby con dos vistas, `engine/three`, modos de visita, modo texto, agentes en reposo, CSP de producción. Plan: `docs/hitos/M4a-plan.md`                                                                                                                                                                                                                                                                 | Eventos, WebSockets, login, editor, otros presets                                      | Se recorre el portfolio de ejemplo en escritorio, móvil y modo texto, sin ninguna violación de la CSP                                                                    | Cerrado (`docs/hitos/M4a-resumen.md`)                                |
| M4b  | Publicar el portfolio, gratis y sin base de datos                                                  | Enlaces y tecnologías por proyecto, sitio personal y `pnpm site:deploy`. Plan: `docs/hitos/M4b-plan.md`                                                                                                                                                                                                                                                                                                                      | Login, editor, eventos reales                                                          | El portfolio del Director está en su dirección `*.workers.dev`                                                                                                           | Cerrado, a falta del primer despliegue (`docs/hitos/M4b-resumen.md`) |
| M3a  | Piloto de TIAG con bajo riesgo: el simulador en el cliente                                         | `packages/simulator`: escenarios sintéticos con PRNG y semilla por carga, que generan `MyzumEvent` válidos; tests de propiedades; test de que no genera visitantes (T29); la regla de ESLint que impide al Worker importarlo sigue en verde                                                                                                                                                                                  | UI, WebSockets, proyecciones del servidor, cualquier dato real                         | `pnpm check` en verde; los tests clave validados con mutación; un puesto del equipo lo hizo por PR con revisión independiente; métricas del piloto en `docs/metricas.md` | Cerrado, con la interfaz incluida (`docs/hitos/M3a-resumen.md`)      |
| M3   | Terminar las proyecciones por modo y los canarios                                                  | `project(evento, modo)` con lista blanca y `.strict()` (ADR 0018); canarios con fast-check (T4); modo seguro con marcas redondeadas y entrega por lotes con jitter (T10); repos privados opt-in (T16); respuesta en simulación independiente de la actividad (T9)                                                                                                                                                            | WebSockets en vivo (el test de 0 frames por `ingest` pasa a M5)                        | Cada amenaza T4, T9, T10, T16 y T29 con su test validado con mutación                                                                                                    | En pausa; lo que falta pasa a M6b                                    |
| M4   | Completar la interfaz sobre M4a                                                                    | Panel Lens con eventos, i18n es/en y filtro pixel                                                                                                                                                                                                                                                                                                                                                                            | Editor visual; otros presets                                                           | La página pública de ejemplo se ve en los tres modos con datos ficticios, sin romper la CSP con Trusted Types                                                            | Pendiente                                                            |
| M6a  | Tu cuenta y tu ciudad, editables desde la web                                                      | Login con GitHub y sesión, tu página, editor de proyectos, agentes, modo y aspecto, importar y exportar, borrar la cuenta. Plan: `docs/hitos/M6a-plan.md`                                                                                                                                                                                                                                                                    | Eventos reales, explorar, registro abierto                                             | El Director cambia el nombre de un agente y el color de una torre desde la web, y se ve en su enlace                                                                     | Hecho; el despliegue va en M6b                                       |
| M6b  | GitHub de verdad, en directo                                                                       | GitHub App sin `Contents`, webhooks con HMAC y extracción por lista blanca, proyecciones por modo (resto de M3), WebSockets y enlaces compartidos (M5)                                                                                                                                                                                                                                                                       | Otros conectores                                                                       | Un build de Kalorika se ve en su torre en los tres modos, redactado según el modo                                                                                        | En curso. Plan: `docs/hitos/M6b-plan.md`                             |
| M7a  | Vecinos                                                                                            | Explorar otras ciudades y viajar entre ellas, favoritas, aparecer solo si quieres, denuncias y desactivar páginas, aviso de privacidad, registro abierto                                                                                                                                                                                                                                                                     | Mensajes y chat entre personas                                                         | Se va de la ciudad del Director a la de otra persona sin escribir su dirección                                                                                           | En curso, en el plan de M6b                                          |
| M5   | Tiempo real                                                                                        | WebSockets con Hibernation (ADR 0006), tickets, enlaces compartidos (ADR 0004) y "ver como visitante"                                                                                                                                                                                                                                                                                                                        | Eventos reales de GitHub                                                               | Los agentes reaccionan en directo a eventos sembrados; un socket de simulación recibe 0 frames en un `ingest`                                                            | Pasa a M6b                                                           |
| M6   | GitHub de verdad                                                                                   | Login con GitHub y sesión (cookies `__Host-`, CSRF, con su ADR), GitHub App sin `Contents`, webhooks con HMAC y extracción por lista blanca, sincronización inicial                                                                                                                                                                                                                                                          | Otros conectores                                                                       | Un evento real de un repo de prueba llega a la oficina en los tres modos, redactado según el modo                                                                        | Repartido entre M6a y M6b                                            |
| M7   | Recepción básica                                                                                   | Visitantes anónimos visibles y emotes predefinidos, con anti-abuso                                                                                                                                                                                                                                                                                                                                                           | Nombres de visitante y chat                                                            | Los visitantes se ven sin guardar IP, ubicación ni user-agent; los límites del plan Free se respetan bajo carga                                                          | Pendiente                                                            |
| M8   | Lanzamiento                                                                                        | Presupuesto de rendimiento, degradación según los límites del plan, releases con SBOM y SLSA, documentación de despliegue y autoalojamiento                                                                                                                                                                                                                                                                                  | Fase 1.5                                                                               | Despliegue en `*.workers.dev` y primera release firmada                                                                                                                  | Pendiente                                                            |

**Estado a 2026-12-27:** M6a y M6b cerrados. M6b se amplió a petición del Director e incluye lo que quedaba
de M3, M5, M6 y M7a (`docs/hitos/M6b-resumen.md`). Quedan M4 (filtro pixel), M7 y M8.

**Siguiente tras el MVP:** Fase 1.5 (nombres de visitante). El editor visual, las copias y el borrado de
cuenta ya están.

## M0: detalle

> **Cerrado el 2026-12-17 con la versión simple** (decisión del Director, ADR 0017,
> "Cierre de M0"): no hay cuenta de máquina ni rulesets nuevos, y se cancelan las tandas
> W1, U1 y R1. CODEOWNERS ampliado, ADR 0019–0023 y los arreglos de documentación pasan
> a un plan posterior. El detalle de abajo queda como referencia.

### Lo que hace el Director en GitHub, en orden

El orden por tandas (web de GitHub, CT como root y CT con tu usuario) está en
`docs/hitos/M0-plan.md`; aquí queda el detalle de cada paso.

**Paso 1. CODEOWNERS ampliado.** El agente abre un PR que añade `/.claude/`, `/CLAUDE.md`,
`/eslint.config.js`, `/docs/adr/` y `/tools/repo-checks/` a `.github/CODEOWNERS`. Tú:

1. Revisa el PR y fusiónalo (o dile al Jefe "fusiona el #N").

**Paso 2. Cuenta de máquina `javihub-bot` y su token.** Desde la web:

1. Crea la cuenta `javihub-bot` con un correo propio (por ejemplo un alias tuyo); en su
   perfil, indica que es una cuenta de máquina gestionada por `JaviHubProject`.
2. En `javihub-bot`, activa el 2FA (Settings → Password and authentication).
3. En `JaviHubProject/myzum` → Settings → Collaborators → Add people → `javihub-bot`. En
   un repo personal no se elige rol: el colaborador tiene escritura y nada de
   administración. No lo añadas a ningún otro repo ni organización: su token classic
   llega a todo lo que llega la cuenta.
4. Acepta la invitación desde `javihub-bot`.
5. En `javihub-bot` → Settings → Developer settings → Personal access tokens → **Tokens
   (classic)** → Generate new token (classic). Un token fine-grained no llega a un repo
   personal de otra cuenta en el que el bot solo es colaborador (decisión del Director
   del 2026-12-17, ADR 0017):
   - **Note:** `myzum-agente`.
   - **Expiration:** 90 días.
   - **Scopes:** solo `repo` (más `read:org` si se aprueba la decisión D1 del plan de M0,
     porque `gh auth login --with-token` lo exige). **Nunca `workflow`**: sin él, GitHub
     rechaza cualquier push del bot que cree o cambie `.github/workflows/`. Tampoco
     `gist`, `delete_repo`, `admin:*` ni `write:packages`.
6. En el CT: inicia sesión con el token del bot (`gh auth login --with-token`, o
   `GH_TOKEN` según la decisión D1) y fija en
   el repo la identidad de los commits del bot (`git config user.name` y
   `git config user.email`, con el correo `noreply` de `javihub-bot`).
7. En el CT: cierra la sesión de `JaviHubProject` (`gh auth logout --user JaviHubProject`)
   y **revoca su token** actual (el que caduca el 2027-12-11) en
   Settings → Developer settings de `JaviHubProject`. Mientras ese token siga en el CT, el
   agente puede actuar como tú y el paso 3 no protege nada.

**Paso 3. Ruleset con aprobación de CODEOWNERS.** En `JaviHubProject/myzum` → Settings →
Rules → Rulesets → `main` → Require a pull request before merging:

1. Required approvals: **1**.
2. Marca **Require review from Code Owners**.
3. Marca **Dismiss stale pull request approvals when new commits are pushed** y
   **Require approval of the most recent reviewable push**, para que un push del bot
   después de tu aprobación no se cuele.
4. Deja la bypass list vacía y guarda.
5. En `JaviHubProject/myzum` → Settings → General → Pull Requests: marca **Allow
   auto-merge**, deja marcado solo **Allow squash merging** y desmarca **Allow merge
   commits** y **Allow rebase merging**. Así la fusión automática del Jefe (Merge Gate)
   funciona y ningún PR se fusiona sin squash, lo que evita llevar a `main` el historial
   del PR #23.

**Paso 3b. Ruleset para todas las ramas.** En Settings → Rules → Rulesets → New branch
ruleset: nombre `todas-las-ramas`, Target branches → Include all branches, marca solo
**Block force pushes**, bypass list vacía y Enforcement **Active**.

**Paso 3c. Credenciales en el CT.** En el CT, con tu usuario:

1. `ls ~/.config/.wrangler/config/ ~/.wrangler/config/ 2>/dev/null` y
   `env | grep -i cloudflare`: no debe haber sesión ni token de Cloudflare. Si los hay,
   `wrangler logout` y quita la variable.
2. `git config --show-origin --get-all credential.helper` y `ls ~/.git-credentials`: no
   debe quedar ningún helper ni archivo con credenciales de `JaviHubProject`; el bot se
   autentica solo con `gh`.

**Paso 4. Prueba.** El agente, ya como `javihub-bot`, abre un PR de prueba. Comprueba
que GitHub no deja fusionarlo (ni desde la web ni con `gh pr merge` del bot) hasta que
tú lo apruebas, y que con `gh pr merge --auto --squash` activado el PR se queda esperando
tu aprobación. Luego se cierra sin fusionar.

**Paso 5. Checklist.** Confirma en la web lo que el token del agente no puede leer y marca
las casillas de `docs/github-checklist.md`: 2FA de `JaviHubProject`, Dependabot alerts y
security updates, secret scanning y push protection, y los cuatro ajustes de Actions.
Opcional: Settings → General → "Automatically delete head branches".

### Lo que hace el Jefe (por PR, revisado por el Director)

1. PR de CODEOWNERS (paso 1).
2. PR de ADR retroactivos 0019–0023 (`docs/INVENTARIO.md`, sección 8) y del índice de
   `docs/adr/README.md`.
3. PR de documentación: el ADR 0016 dice "editor (M6) y login (M3)" (debe decir login en
   M6 y editor en la Fase 1.5); los badges del README pasan a los reales de CI y
   Scorecard.
4. Tarea final, tras el paso 4: PR que copia `docs/security/settings-tras-M0.json` a
   `.claude/settings.json` (permisos de la fase 2 del ADR 0017; el Director instala
   además como root `docs/security/managed-settings-tras-M0.json`) y actualiza el ADR 0017 (el ruleset pasa a ser el control de fondo; el
   `ask` y CLAUDE.md quedan como defensa en profundidad) y el README ("token limitado a
   este repositorio" pasa a ser verdad para la cuenta del bot).
