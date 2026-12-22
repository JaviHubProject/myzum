# Plan de M4a: el front que se puede ver

- **Estado:** propuesta para la gate 1. Se aprueba fusionando este PR.
- **Referencia visual:** `prototipos/myzum/` (cómo verlo, en `prototipos/README.md`).

## Qué se podrá ver al terminar

Abres Myzum en el navegador y ves la ciudad con una torre por cada proyecto de
`examples/demo.myzum.yaml`. Eliges una, se abre y entras en su oficina, con los agentes
paseando y trabajando. Puedes cambiar a la vista de tarjetas y entre los tres modos de
visita. Funciona en el móvil y en modo texto.

## Entra y no entra

- **Entra:** lobby con las dos vistas, oficina `web-app`, zoom, modos de visita, modo texto,
  agentes en reposo con el A* de `engine/core`, CSP de producción activa.
- **No entra:** eventos (llegan con el simulador, M3a), WebSockets, login, editor, otros
  presets y despliegue.

## PRs

| PR  | Qué incluye                                                                                                                     | Puesto, modelo y esfuerzo       | Sensible                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------- |
| 1   | `apps/web` con Vite; el Worker sirve los estáticos con la CSP del ADR 0010; carga del snapshot público; **modo texto completo** | `desarrollador`, `opus` alto    | **Sí:** dependencias, CSP y datos a visitantes |
| 2   | Vista de tarjetas, cabecera, modos de visita, gestos y teclado                                                                  | `desarrollador`, `sonnet` medio | No                                             |
| 3   | `engine/three`: carga de `.glb`, oficina fusionada, agentes con A* y animaciones; se entra desde las tarjetas                   | `desarrollador`, `opus` medio   | No                                             |
| 4   | Vista de ciudad: parcelas de 1 a 50 proyectos, torres, apertura y zoom                                                          | `desarrollador`, `opus` medio   | No                                             |
| 5   | Test en navegador con la CSP de producción, presupuesto de tamaño, captura en el README                                         | `qa`, `sonnet` alto             | **Sí:** toca la CI                             |

El 2 y el 3 pueden ir en paralelo después del 1. El hito ya enseña algo desde el PR 2, y si
hay que parar en el 3, Myzum se puede enseñar igual.

**Zonas de control autorizadas**

- PR 1: `apps/web/package.json`, `apps/worker/package.json`, `package.json`,
  `pnpm-lock.yaml`, `CLAUDE.md` (solo la línea de `apps/web` en "Estructura") y
  `pnpm-workspace.yaml` (solo si Vite necesita un `allowBuilds`, con el motivo en el PR).
- PR 3: `packages/engine/package.json`, `pnpm-lock.yaml`.
- PR 5: `package.json`, `apps/web/package.json`, `pnpm-lock.yaml`,
  `.github/workflows/ci.yml`.

Dependencias nuevas que autoriza este plan: `vite`, `three`, `@types/three` y, solo para
tests, `playwright`. Versiones exactas y con la espera de 7 días de siempre. Cualquier otra
va como propuesta.

## Topes

- Descarga inicial sin 3D, con tarjetas y modo texto: 70 kB comprimidos. Three.js y el código
  3D: 250 kB. Modelos: 1,5 MB.
- Objetivo de fluidez: 60 fps en un portátil normal y 30 en un móvil medio, con
  `devicePixelRatio` limitado a 2 y sin dibujar cuando la pestaña está oculta. Se mide en el
  PR 4; el prototipo aún no se ha medido en equipos reales.
- Si el presupuesto de tokens se agota, se recorta en este orden: tren, barcos y gente;
  reflejos del agua; seguimiento del agente. Nunca el modo texto ni la CSP.

## Decisiones del Director

1. **Lobby con dos vistas, ciudad por defecto** (ADR 0024). Propuesta: sí.
2. **M4a va antes que M3a.** El simulador se enchufa después a algo que ya se ve.
   Propuesta: sí.
3. **Enlace público al cerrar el hito**, solo con datos ficticios, en `*.workers.dev`. Lo
   despliegas tú, después de la auditoría de cierre. Propuesta: sí, como último paso.
