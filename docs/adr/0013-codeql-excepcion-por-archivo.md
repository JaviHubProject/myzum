# ADR 0013: Excepción de CodeQL como alerta descartada, no como regla ni ruta excluida

- **Estado:** Aceptada (revisada el 2026-12-16)
- **Fecha:** 2026-12-16

## Contexto

CodeQL (`security-extended`) marca `js/file-access-to-http` en
`tools/assets/src/lib/fetch-pack.ts`: la URL de descarga de los packs se construye con el
nombre del zip, que se lee del lockfile. Esa regla detecta exfiltración de archivos por
red, y es valiosa justo donde más importa: el worker y el frontend.

## Decisión

- **No se excluye nada** en `.github/codeql/codeql-config.yml`: todas las reglas
  analizan todo el repo, incluido `fetch-pack.ts`.
- Esa alerta concreta se **descarta a mano en code scanning como "won't fix"**, con una
  justificación que queda registrada junto a la alerta (quién, cuándo y por qué):
  - Es un **script de desarrollo que no se despliega** (`pnpm assets:fetch`).
  - Descarga solo desde una **lista de hosts permitidos**, por https y sin credenciales
    ni puertos, comprobada también tras las redirecciones y cubierta por tests
    (`tools/assets/test/fetch-pack.test.ts`).
  - Lo descargado se **verifica por SHA-256** contra el lockfile antes de usarse.

## Alternativas consideradas

- **Excluir la regla en todo el repo**: dejaría sin vigilar el worker y el frontend
  (la primera versión hizo esto y se revirtió).
- **Excluir el archivo con `paths-ignore`** (la versión anterior de este ADR): el resto de
  reglas dejaba de analizar `fetch-pack.ts`, justo un archivo que descarga de la red.
- **Comentario de supresión en la línea**: code scanning no los admite para JavaScript
  (los comentarios `lgtm` dejaron de funcionar al cerrar LGTM).
- **Reestructurar el código para esquivar el análisis**: escondería el flujo sin
  reducir el riesgo.

## Consecuencias

- Todas las reglas, salvo la alerta descartada, siguen analizando `fetch-pack.ts`.
- El descarte va ligado a esa alerta (regla + ubicación). Si el código cambia lo bastante
  como para que CodeQL la vea como otra alerta, vuelve a aparecer abierta y hay que
  revisarla de nuevo: es lo que queremos.
- El descarte es un ajuste del repo, no está en git: este ADR es su registro, y el
  texto de la justificación debe coincidir con él.
- Cualquier código nuevo que lea archivos y haga peticiones de red sigue disparando la
  alerta en todo el repo.
