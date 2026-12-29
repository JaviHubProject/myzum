# ADR 0007: La GitHub App no pide el permiso `Contents: read`

- **Estado:** Aceptada
- **Fecha:** 2026-12-16

## Contexto

El requisito es que Myzum **nunca tenga acceso al contenido del código**. Pero GitHub solo
envía los eventos `push` y `release` a las apps que tienen `Contents: read`, y ese permiso
permite descargar el código completo de cualquier repo donde esté instalada. Si la clave
privada de la app se filtra, quien la tenga puede leer el código de todos los usuarios.

## Decisión

Permisos de la GitHub App (todos de **solo lectura**):

| Permiso              | Para qué                                           |
| -------------------- | -------------------------------------------------- |
| Metadata             | obligatorio; nombre, visibilidad e id del repo     |
| Actions              | eventos `workflow_run` y `workflow_job` (ADR 0049) |
| Checks               | evento `check_suite`                               |
| Code scanning alerts | evento `code_scanning_alert`                       |
| Dependabot alerts    | evento `dependabot_alert`                          |

- **Sin `Contents`.** La actividad de commits se deduce de `workflow_run` y
  `check_suite`, que incluyen `head_sha`, `head_branch` y `head_commit`.
- Las **releases** se obtienen de la API pública (`GET /repos/{o}/{r}/releases`) en la
  sincronización inicial y al recibir un `workflow_run` completado del workflow que el
  dueño marque como "de release". Solo funciona en repos públicos.
- Los permisos están codificados en el **App Manifest** versionado del repo, así un
  cambio de permisos pasa por revisión en un PR.

## Alternativas consideradas

- **Pedir `Contents: read` y limitar en código los endpoints que se llaman**: el
  permiso seguiría existiendo en el token. Una lista blanca en código no protege contra
  el robo de la clave.

## Consecuencias

- **Mínimo privilegio real**: ni siquiera con la clave de la app comprometida se puede
  leer código.
- Un repo sin GitHub Actions no muestra actividad de commits. Ese caso queda cubierto por
  el conector "manual" y por otros conectores futuros.
- Las releases de repos privados no se muestran. Es coherente con la privacidad por
  defecto.
- Se documenta en THREAT_MODEL como decisión de mínimo privilegio.
