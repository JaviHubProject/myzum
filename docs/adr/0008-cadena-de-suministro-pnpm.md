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

## Excepciones de licencia en la revisión de dependencias

La revisión de dependencias de la CI solo admite licencias de la lista `allow-licenses`
(`.github/workflows/ci.yml`). Cada excepción va por paquete, nunca por licencia.

- **`@img/sharp-*`** (binarios nativos de sharp; libvips es LGPL-3.0-or-later), aprobada el
  2026-12-16:
  - **Motivo:** es una dependencia solo de desarrollo y CI. Llega a través de `miniflare`
    (`wrangler` y los tests) y de `tools/assets` (conversión de texturas a WebP). sharp
    carga libvips por enlace dinámico. No se distribuye ni entra en el bundle del Worker
    ni en los assets publicados.
  - **Alcance:** se enumeran los paquetes por nombre y sin versión, para que las subidas
    de Dependabot no vuelvan a fallar por algo ya decidido. LGPL no se añade a la lista
    global, así que cualquier otro paquete con esa licencia sigue fallando.
  - **Revisión obligatoria:** si algún día se distribuyen binarios, imágenes de contenedor
    o paquetes que incluyan sharp o libvips, hay que reevaluar la excepción y las
    obligaciones de la LGPL antes de publicarlos.

## Incidentes

- 2026-12-16: [`trustPolicy` bloquea `@cloudflare/vitest-pool-workers@0.23.0`](../security/2026-12-16-trust-downgrade-vitest-pool-workers.md).
  Falso positivo correcto: versión publicada sin procedencia que solo anunciaba que el
  paquete estaba obsoleto. Se cambió al sucesor con procedencia, sin excepciones.
- `allowBuilds` deniega explícitamente (`false`) `esbuild` y `workerd`: sus scripts solo
  comprueban o descargan un binario que ya llega como dependencia opcional de la
  plataforma. El build del Worker y los tests funcionan sin ellos.
