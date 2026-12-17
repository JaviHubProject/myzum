# Ajustes de GitHub (los hace el Director, desde la web)

Ningún agente cambia la configuración del repo. Marca cada punto al hacerlo.

**Estado leído el 2026-12-17** por el Jefe con `gh api`, en solo lectura y con el token del
agente. `[x]` significa comprobado, con la prueba al lado. `[ ]` **por confirmar** significa
que GitHub no deja leerlo con ese token (403, por no tener Administration ni permisos de
seguridad): lo comprueba el Director en la web y marca la casilla.

## Cuenta

- [ ] 2FA activado. **Por confirmar:** `GET /user` devuelve `two_factor_authentication: null`
      con un token fine-grained.
- [ ] Token de Claude Code: fine-grained, solo este repo, con caducidad, y los permisos mínimos (Contents y Pull requests de escritura; nada de Administration).
      Prueba: prefijo `github_pat_`, caduca el 2027-12-11; los endpoints de administración
      devuelven 403; el agente ya ha creado ramas y PRs. El alcance "solo este repo" no se
      puede leer por API: **por confirmar** en la página del token. Este token se revoca en
      M0, cuando el agente pase a usar el de `javihub-bot`.

## Advanced Security (Settings → Advanced Security)

- [x] Private vulnerability reporting. Prueba: `GET /private-vulnerability-reporting` →
      `enabled: true`.
- [x] Dependency graph. Prueba: el job "Revisión de dependencias" (`dependency-review-action`,
      que lo necesita) es un check obligatorio y pasa en los PRs.
- [ ] Dependabot alerts y security updates. **Por confirmar** (403). Las actualizaciones de
      versión sí funcionan: Dependabot abrió los PRs #2 a #15.
- [x] Code scanning con CodeQL. Prueba: el workflow `CodeQL` pasa en `main` (#21 y #22) y
      el ruleset exige sus resultados.
- [ ] Secret scanning y push protection. **Por confirmar** (403). gitleaks en la CI cubre el
      historial, pero no bloquea el push.

## Actions (Settings → Actions → General)

Los cuatro devuelven 403 con el token del agente. **Por confirmar** en la web.

- [ ] Workflow permissions: solo lectura. (Todos los workflows declaran además
      `permissions: {}` y permisos por job, así que lo hacen cumplir aunque este ajuste
      fallara.)
- [ ] Desmarcado "Allow GitHub Actions to create and approve pull requests".
- [ ] "Require actions to be pinned to a full-length commit SHA". (Hoy todas las Actions
      están fijadas por SHA, y zizmor lo revisa en la CI.)
- [ ] Fork PRs: "Require approval for all external contributors".

## Ruleset de la rama principal (Settings → Rules → Rulesets)

Ruleset `main` (id 29745570), leído con `GET /rulesets/29745570`.

- [x] Target: Default branch. Estado: Active. Bypass list vacía. Prueba: `~DEFAULT_BRANCH`,
      `enforcement: active`, `bypass_actors: []` y `current_user_can_bypass: never`.
- [x] Restrict deletions y Block force pushes. Prueba: reglas `deletion` y
      `non_fast_forward`.
- [x] Require a pull request before merging (0 aprobaciones si trabajas solo) y conversation resolution.
      Prueba: `required_approving_review_count: 0` y
      `required_review_thread_resolution: true`. **M0 lo sube a 1 con
      `require_code_owner_review`** (ADR 0017, paso 3 de M0 en `docs/ROADMAP.md`).
- [x] Merge methods: Squash y Rebase. Prueba: `allowed_merge_methods: [squash, rebase]`. (El
      repo sigue permitiendo merge commits en Settings → General, pero el ruleset manda.)
- [x] Require status checks (fuente: GitHub Actions) + branches up to date. Añádelos cuando la CI haya corrido una vez.
      Prueba: los 6 checks (lint/tipos/tests, gitleaks, zizmor, revisión de dependencias
      y los dos de CodeQL) con `integration_id` de GitHub Actions y
      `strict_required_status_checks_policy: true`.
- [x] Require code scanning results: CodeQL, High or higher. Prueba: regla `code_scanning`
      con CodeQL, `security_alerts_threshold: high_or_higher`.

## Repo

- [x] SECURITY.md con el enlace al formulario de reporte privado. Prueba: enlaza
      `/security/advisories/new`.
- [x] LICENSE.
- [x] Si es tu plantilla: Settings → General → "Template repository". No aplica: Myzum no es
      una plantilla (`is_template: false`).
