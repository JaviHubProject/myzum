# Cómo contribuir a Myzum

¡Gracias por tu interés! Esta guía resume cómo trabajamos. Lee también el
[código de conducta](CODE_OF_CONDUCT.md) y la [política de seguridad](SECURITY.md).

## Requisitos

- Node.js 24 LTS o superior (ver `.node-version`).
- pnpm 12.29 o superior (`npm i -g pnpm@12.29.0`).
- Opcional: los zips de Kenney en `vendor/kenney/` (ver [docs/assets.md](docs/assets.md)).

## Primeros pasos

```bash
pnpm install --frozen-lockfile
pnpm check          # lint + formato + tipos + tests + licencias de assets
```

## Convenciones

- **Conventional Commits**: `feat:`, `fix:`, `docs:`, `test:`, `build:`, `ci:`, `chore:`,
  `refactor:`, `perf:`. Para cambios de seguridad usa el ámbito `security`, p. ej.
  `fix(security): …`. Los commits generan el changelog y la versión semver.
- Commits pequeños, cada uno con los tests en verde.
- TypeScript estricto. Nada de `any` sin justificar.
- Interfaz en español e inglés: todo texto visible va en los diccionarios de i18n.

## Reglas de seguridad que el CI hace cumplir

- **Nada de `innerHTML`, `outerHTML`, `insertAdjacentHTML` ni `document.write`.** Usa el
  helper `h()` o `textContent` (ver [ADR 0010](docs/adr/0010-csp-y-trusted-types.md)).
- **Nada de `eval` ni equivalentes.**
- **El worker no puede importar `@myzum/simulator`** ([ADR 0005](docs/adr/0005-simulador-en-cliente.md)).
- **Toda salida hacia visitantes pasa por una proyección por modo con lista blanca** y su
  esquema estricto ([ADR 0002](docs/adr/0002-redaccion-en-servidor-con-lista-blanca.md)).
  Un campo nuevo en un evento no llega a ningún visitante hasta que lo añades a mano a
  la proyección del modo y a los tests de canarios.
- **Ningún secreto en el repo.** Locales en `.dev.vars` (ignorado); en producción,
  `wrangler secret put`. gitleaks revisa cada push.
- **Assets**: solo licencias CC0 u otras compatibles y sin restricciones; cada archivo
  necesita su entrada en [ASSETS_LICENSES.md](ASSETS_LICENSES.md) o el CI falla.
- **Dependencias nuevas**: justifícalas en el PR. pnpm rechaza versiones con menos de
  3 días y bloquea los scripts de instalación salvo los aprobados en `allowBuilds`.

## Decisiones de arquitectura

Si tu cambio toma una decisión relevante de arquitectura o seguridad, añade un ADR corto
en [docs/adr/](docs/adr/) copiando [la plantilla](docs/adr/0000-plantilla.md).

## Pull requests

1. Rama desde `main`.
2. `pnpm check` en verde.
3. Describe el qué y el porqué; enlaza el issue si existe.
4. Si tocas modos de visitante, presencia o autorización, añade o amplía los tests de
   redacción, presencia o aislamiento.
