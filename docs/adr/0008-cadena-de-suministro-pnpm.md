# ADR 0008: Endurecimiento de la cadena de suministro con pnpm 12

- **Estado:** Aceptada
- **Fecha:** 2026-12-16

## Contexto

Los ataques recientes a npm (cuentas de mantenedores robadas, gusanos que se propagan por
`postinstall`) publican versiones maliciosas que suelen detectarse en horas o días. Un
`pnpm install` sin restricciones las instala nada más publicarse y ejecuta sus scripts
con los permisos del desarrollador o del runner de CI.

## Decisión

En `pnpm-workspace.yaml`:

- `minimumReleaseAge: 10080`: no se instalan versiones con menos de 7 días (subido desde 3 para alinearlo con el cooldown de Dependabot que exige zizmor).
- `trustPolicy: no-downgrade`: falla si una versión nueva tiene menos pruebas de
  confianza (procedencia, firma) que las anteriores.
- `blockExoticSubdeps: true`: ninguna subdependencia desde git o tarballs arbitrarios.
- `allowBuilds`: los scripts de instalación están bloqueados salvo una lista blanca
  explícita, revisada en PR.
- Versiones exactas en `package.json` y `pnpm install --frozen-lockfile` en CI.

En CI: GitHub Actions fijadas por SHA, `permissions: read-all` por defecto, Dependabot
para npm y Actions (que respeta la misma espera), y SBOM CycloneDX con procedencia SLSA
en cada release.

## Alternativas consideradas

- **npm o Yarn**: no tienen hoy una combinación equivalente de espera mínima, política de
  confianza y lista blanca de builds en el propio gestor.

## Consecuencias

- Las correcciones urgentes de seguridad de una dependencia tardan hasta 7 días en poder
  instalarse. Para emergencias existe `minimumReleaseAgeExclude`, que se usa con un PR
  justificado.
- La primera vez que se añade una dependencia puede fallar por ser demasiado nueva. Se
  fija la última versión madura.
