# ADR 0013: Excepción de CodeQL acotada a un archivo, no a una regla

- **Estado:** Aceptada
- **Fecha:** 2026-12-16

## Contexto

CodeQL (`security-extended`) marca `js/file-access-to-http` en
`tools/assets/src/lib/fetch-pack.ts`: la URL de descarga de los packs se construye con el
nombre del zip, que se lee del lockfile. Esa regla detecta exfiltración de archivos por
red, y es valiosa justo donde más importa: el worker y el frontend.

## Decisión

- Excluir **solo ese archivo** del análisis (`paths-ignore` en
  `.github/codeql/codeql-config.yml`). La regla sigue activa en el resto del repo.
- Justificación de la excepción:
  - Es un **script de desarrollo que no se despliega**.
  - Descarga solo desde una **lista de hosts permitidos**, por https y sin credenciales
    ni puertos, comprobada también tras las redirecciones y cubierta por tests.
  - Lo descargado se **verifica por SHA-256** contra el lockfile antes de usarse.

## Alternativas consideradas

- **Excluir la regla en todo el repo**: dejaría sin vigilar el worker y el frontend
  (la primera versión hizo esto y se revirtió).
- **Reestructurar el código para esquivar el análisis**: escondería el flujo sin
  reducir el riesgo.

## Consecuencias

- El resto de reglas tampoco analiza ese archivo. Lo mantenemos pequeño, con tests, y se
  revisa en PR (CODEOWNERS cubre `tools/assets/`).
- Cualquier código nuevo que lea archivos y haga peticiones de red fuera de ese archivo
  sigue disparando la alerta.
