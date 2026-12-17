# Ajustes de GitHub (los hace el Director, desde la web)

Ningún agente cambia la configuración del repo. Marca cada punto al hacerlo.

## Cuenta

- [ ] 2FA activado.
- [ ] Token de Claude Code: fine-grained, solo este repo, con caducidad, y los permisos mínimos (Contents y Pull requests de escritura; nada de Administration).

## Advanced Security (Settings → Advanced Security)

- [ ] Private vulnerability reporting.
- [ ] Dependency graph.
- [ ] Dependabot alerts y security updates.
- [ ] Code scanning con CodeQL.
- [ ] Secret scanning y push protection.

## Actions (Settings → Actions → General)

- [ ] Workflow permissions: solo lectura.
- [ ] Desmarcado "Allow GitHub Actions to create and approve pull requests".
- [ ] "Require actions to be pinned to a full-length commit SHA".
- [ ] Fork PRs: "Require approval for all external contributors".

## Ruleset de la rama principal (Settings → Rules → Rulesets)

- [ ] Target: Default branch. Estado: Active. Bypass list vacía.
- [ ] Restrict deletions y Block force pushes.
- [ ] Require a pull request before merging (0 aprobaciones si trabajas solo) y conversation resolution.
- [ ] Merge methods: Squash y Rebase.
- [ ] Require status checks (fuente: GitHub Actions) + branches up to date. Añádelos cuando la CI haya corrido una vez.
- [ ] Require code scanning results: CodeQL, High or higher.

## Repo

- [ ] SECURITY.md con el enlace al formulario de reporte privado.
- [ ] LICENSE.
- [ ] Si es tu plantilla: Settings → General → "Template repository".
