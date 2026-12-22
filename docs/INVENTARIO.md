# Inventario del proyecto (adopción de TIAG)

Hecho por el Jefe el 2026-12-17 con `/adoptar`, en la rama `chore/tiag`, **solo con
lecturas**: no se ha editado código, ni instalado, ni cambiado nada en GitHub. Lo que no
se ha podido comprobar desde aquí va marcado como **por confirmar**.

## 1. Qué hace el producto

Myzum ("my zoom") es una plataforma open source (MIT) de portfolios en tiempo real. Cada
persona tiene una URL con un **hub** de tarjetas; cada proyecto es una **oficina 3D
isométrica** con agentes que reaccionan a eventos reales de GitHub (builds, despliegues,
alertas). Los visitantes solo miran, en uno de tres modos que decide el servidor:
**completo**, **seguro** (sin datos de seguridad ni sensibles) y **simulación** (eventos
sintéticos generados en el navegador). La seguridad, la privacidad y el aislamiento entre
usuarios son parte del producto, que además sirve de portfolio DevSecOps del autor.

**Estado real del código** (al día el 2026-12-22): hay interfaz completa con datos propios y
actividad inventada; faltan los eventos reales, el login y las visitas en directo.

| Pieza                | Estado                                                                                                                                                                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared`    | Hecho (M1 y M3 PR 1): config versionada v1 con migraciones, eventos, ids, modos, snapshot por modo, visitante y mensajes WS                                                                                                         |
| `packages/engine`    | `core/` (M1): rejilla, A\*, PRNG con semilla, FSM de agentes, reacciones, reparto de salas y el preset web-app. `three/` (M4a): la ciudad y las oficinas en 3D                                                                      |
| `apps/worker`        | Hecho M2: Hono, cabeceras y CSP, lista blanca de Host, índice D1, `PageDO` con SQLite, `GET /api/p/:slug` y punto de entrada de desarrollo para la siembra. Además, el sitio personal sin base de datos (`site-entry.ts`, ADR 0027) |
| `apps/web`           | Hecho (M4a, M4b y M3a): ciudad, tarjetas, oficina en 3D, modo texto, enlaces y simulación                                                                                                                                           |
| `packages/simulator` | Hecho (M3a): cinco historias con semilla, solo en el navegador                                                                                                                                                                      |
| `tools/`             | `assets` (descarga verificada, build y licencias), `dev-seed` (siembra local) y `repo-checks` (Trojan Source y pareja `wrangler`/`workers-types`); `site` (publicar el sitio personal)                                              |

Unas 2.500 líneas de TypeScript de producto. Hitos: Fase 0, M1 y M2 cerrados; M3 en curso
con #21 y #22 fusionados y en pausa por la adopción.

## 2. Stack y cómo se ejecuta

- **Lenguaje:** TypeScript 6.0 estricto, ESM. Node ≥ 24, pnpm 12.29 (monorepo con
  workspaces `apps/*`, `packages/*` y `tools/*`).
- **Backend:** Cloudflare Workers (plan Free) con Hono 4, Durable Objects con SQLite (uno
  por página) y D1 (índice global). Wrangler 4.
- **Frontend:** Vite + TS sin framework, DOM/CSS para el hub y Three.js solo en
  las oficinas, con import dinámico.
- **Validación:** zod en `packages/shared`.
- **Comandos:** `pnpm check` (lint, formato, tipos, tests, licencias de assets y
  `repo:check`; lo mismo que la CI), `pnpm dev:worker` y `pnpm seed`.

## 3. Tests

- **vitest 4**; los tests del Worker corren dentro de workerd con
  `@cloudflare/vitest-plugin`. Hay tests de propiedades con fast-check (A\*).
- **Ejecutados hoy:** `pnpm test` → **22 archivos, 242 tests, todos en verde** (17 s). Lint,
  tipos, formato, `assets:check` y `repo:check` también en verde. El árbol sigue limpio
  después (los tests solo escriben en directorios temporales o ignorados).
- **Cubren:** esquemas y migraciones de config, snapshot por modo, visitante y WS; A\*,
  agentes y presets; cabeceras, Host, D1, `PageDO`, ruta pública con sus canarios, siembra
  (incluido un test del bundle de producción) y las herramientas de `tools/`.
- **Desde M4a:** `apps/web` y `packages/simulator` tienen tests, y `pnpm test:e2e` recorre la
  web en un navegador. No se mide cobertura.
- **Práctica del equipo:** los tests clave se validan con mutación (se mete el fallo a
  propósito).

## 4. CI

| Workflow        | Qué comprueba                                                                                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`        | `check` (todo `pnpm check` por pasos), `gitleaks` (binario con SHA-256 fijado), `zizmor` (seguridad de los workflows) y revisión de dependencias en PRs (licencias en lista blanca) |
| `codeql.yml`    | JS/TS y Actions con `security-extended`, en PR, en `main` y cada semana; una sola alerta descartada (ADR 0013)                                                                      |
| `scorecard.yml` | OpenSSF Scorecard en `main`, semanal y al cambiar la protección de rama                                                                                                             |

Todas las Actions están fijadas por SHA, con `permissions: {}` arriba y permisos mínimos
por job, y `persist-credentials: false`. No hay todavía workflow de releases (SBOM y
SLSA están previstos en M8).

## 5. Seguridad

- **Escaneo de código:** CodeQL (`security-extended`) y Scorecard.
- **Secretos:** gitleaks en cada push. Los locales van en `.dev.vars` (ignorado y denegado
  a la herramienta de lectura de los agentes) y los de producción con
  `wrangler secret put`. El único secreto de desarrollo es `DEV_SEED_TOKEN`.
- **Dependencias:** versiones exactas, `minimumReleaseAge` de 7 días,
  `trustPolicy: no-downgrade`, `blockExoticSubdeps` y scripts de instalación denegados uno
  a uno. Dependabot semanal con cooldown de 7 días y grupo `cloudflare`.
- **Permisos de Actions:** solo lectura por defecto en todos los workflows; escritura solo
  en `security-events` y `id-token` de Scorecard y CodeQL.
- **Ruleset de `main`** (leído el 2026-12-17, según el ADR 0017): activo, sin bypass, con PR
  obligatorio, checks de CI y CodeQL, y prohibición de force push y de borrado. **0
  aprobaciones obligatorias.**
- **Permisos de los agentes** (`.claude/settings.json`): `deny` para el push a
  `main`/`master`, el force push, `gh repo edit|delete`, `gh secret`, `gh ruleset` y la
  lectura de `.dev.vars`/`.env`/`.env.local`/`secrets/`. `ask` para `gh pr merge`,
  `gh api`, `curl`, `wget` y la instalación de paquetes. Comprobado hoy: la lectura de
  `apps/worker/.dev.vars` se deniega; `package.json` y `.dev.vars.example` se leen.
- **Documentación:** `SECURITY.md`, `THREAT_MODEL.md` (STRIDE con tests asignados a hitos),
  17 ADR e informes en `docs/security/`.
- **Ajustes de GitHub de `docs/github-checklist.md`:** el archivo tiene todas las casillas
  sin marcar, aunque varias ya están hechas (ruleset, CodeQL, reporte privado). **Por
  confirmar** el resto: no lo he comprobado porque `gh api` pide permiso.

## 6. Deuda técnica y riesgos visibles

1. **Fusionar depende del cliente.** Con 0 aprobaciones y el agente usando el token del
   Director, solo frenan una fusión el `ask` y CLAUDE.md. Pendiente en M0 (ADR 0017):
   cuenta de máquina y aprobación obligatoria de CODEOWNERS.
2. **CODEOWNERS no cubre las fronteras de control de los agentes:** `.claude/`,
   `CLAUDE.md`, `eslint.config.js` (impone las reglas de seguridad), `docs/adr/`,
   `tools/repo-checks/`, `tools/dev-seed/` y `.gitignore`. Un PR podría relajar una regla
   de ESLint o un permiso sin la revisión explícita que sí exigen `apps/worker/` o
   `.github/`.
3. **Mayores retenidas en Dependabot:** vitest 5, TypeScript 7, `@types/node` > 24 y
   hono 5 (detalle en CLAUDE.md).
4. **Pareja `wrangler`/`workers-types`/`vitest-plugin`:** se sube a mano y a la vez
   (`repo:check` lo vigila).
5. **Incoherencias en la documentación:**
   - El ADR 0016 dice "editor (M6) y login (M3)", pero la hoja de ruta pone el login en M6
     y el editor en la Fase 1.5.
   - Los badges del README dicen "pendiente hasta que exista el repositorio público", y el
     repo ya es público (#7).
   - `docs/github-checklist.md` está sin marcar.
   - `.gitignore` ignora `.env*`, así que un futuro `.env.example` no se podría versionar
     (hoy no hay ninguno; el que existe es `.dev.vars.example`).
6. **Ramas viejas:** 16 locales y 17 remotas ya fusionadas o cerradas, incluida
   `dependabot/npm_and_yarn/typescript-7.0.2`, de un PR cerrado. Limpiarlas es decisión
   del Director. `chore/tiag` aún no está en el remoto.
7. **Partes sin código ni dueño:** `apps/web`, `packages/simulator` y `engine/three|hub`
   están vacíos; el riesgo de diseño se concentra en M4.
8. **Decisiones sin ADR** (ver la sección 8): plataforma Hono/Workers, frontend sin
   framework y contratos zod versionados.
9. **Sesión y autenticación sin diseñar:** el README promete cookies `__Host-` y CSRF, pero
   no hay ADR ni código. Necesita su ADR antes de M6.

## 7. Convenciones del equipo humano

- **Ramas:** `tipo/tema` (`feat/m2-page-do`, `fix/astar-optimal`, `ci/…`, `docs/…`,
  `chore/…`), siempre desde `main`.
- **Commits:** Conventional Commits en inglés, con ámbito (`feat(worker):`,
  `fix(security):` para seguridad) y pequeños; cada uno pasa `pnpm check`.
- **PRs:** uno por pieza del hito ("M2 PR 4 — …"), fusionados con squash y el número del PR
  en el título; resumen de hito en `docs/`.
- **Revisión:** CODEOWNERS con `@JaviHubProject` en todo y en las fronteras de seguridad,
  aunque hoy el ruleset no exige su aprobación.
- **Idioma:** documentación, interfaz y comentarios en español; identificadores y commits
  en inglés.
- **Decisiones:** cualquier decisión relevante, como ADR en `docs/adr/`.

## 8. Decisiones ya tomadas y ADR retroactivos propuestos

Las decisiones de seguridad ya tienen ADR (0001 a 0017). Faltan las de plataforma y
diseño, que un agente podría deshacer "por mejorar". Propuesta, sin escribirlos todavía
(0018 queda reservado a las proyecciones por modo de M3, según el ADR 0017):

| ADR  | Decisión que ya está en el código                                                                                                                                                             |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0019 | **Plataforma:** Cloudflare Workers Free + Hono + Durable Objects SQLite + D1, con un despliegue 100 % gratuito y los límites del plan como requisito de diseño                                |
| 0020 | **Frontend sin framework:** Vite + TS, DOM/CSS para hub, paneles y modo texto; Three.js solo en las oficinas, con import dinámico; `engine/core` sin dependencia de Three                     |
| 0021 | **Contratos en `packages/shared` con zod:** `PageConfig` versionado con migraciones encadenadas, versiones futuras rechazadas y esquemas `.strict()` como frontera entre paquetes             |
| 0022 | **Ids con tipo propio y origen controlado:** `PageId`/`AccountId` _branded_; un `PageId` solo sale de D1 o del generador, y ESLint prohíbe fabricarlo o usar el binding fuera de `pageStub()` |
| 0023 | **Tests en el runtime real:** los del Worker corren en workerd (`@cloudflare/vitest-plugin`), con propiedades (fast-check) y validación por mutación de los tests clave                       |

## 9. Convivencia y alcance inicial de los agentes

- Los agentes trabajan siempre por PR desde una rama propia, respetan CODEOWNERS y las
  convenciones de arriba, y no reescriben código que funciona solo por estilo.
- **Zonas de control:** la lista única está en CLAUDE.md ("Zonas de control"). Un agente
  solo las toca si el plan aprobado del hito las incluye para ese PR; las marcadas
  "Nunca" no se tocan en ningún caso.
- **Con revisión de seguridad obligatoria** (revisor con contexto limpio y mutación):
  `apps/worker/src/security/`, `apps/worker/src/page/` y las proyecciones y esquemas de
  `packages/shared`.
