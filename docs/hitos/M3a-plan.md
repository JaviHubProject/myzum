# Plan de M3a: la simulación, a la vista

- **Estado:** aprobado por delegación. El Director pidió el 2026-12-22, en el chat, seguir con
  los hitos marcados y que el Jefe pasase las gates en su ausencia. Se revisa a su vuelta.
- **Cambio sobre la hoja de ruta:** M3a dejaba fuera la interfaz porque iba antes que M4a. Ahora
  la oficina ya existe, así que el simulador se enchufa a ella en el mismo hito. Un generador de
  eventos que no se ve no cumple "cada hito termina en algo que se puede ver o probar".

## Qué se podrá ver al terminar

Eliges **Simulación** y el distrito cobra vida: un agente lanza un build, la cinta avanza, algo
falla y corren a arreglarlo; salta una alerta y se enciende la baliza. Entras en una torre y
puedes provocarlo tú: romper los tests, lanzar una alerta o desplegar.

## PRs

| PR  | Qué incluye                                                                                                       | Sensible                        |
| --- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| 1   | `packages/simulator`: escenarios con PRNG que generan `MyzumEvent` válidos. Tests de propiedades y T29            | No                              |
| 2   | Reacciones en la escena (cinta, racks, baliza, bocadillos), registro de actividad y botones para provocar eventos | No                              |
| 3   | Correcciones de la auditoría de cierre de M4b y M3a                                                               | **Sí:** proyección y despliegue |
| 4   | Cierre de M4a, M4b y M3a: resúmenes, hoja de ruta y modelo de amenazas                                            | No                              |

**Zonas de control autorizadas:** `packages/simulator/package.json`, `apps/web/package.json` y
`pnpm-lock.yaml`, solo para enlazar paquetes del repo. Ninguna dependencia nueva. En el PR 4,
`THREAT_MODEL.md` y `CLAUDE.md` (solo "Comandos" y "Estado actual").

## Reglas que no se tocan

- El simulador corre **solo en el navegador** (ADR 0005). La regla de ESLint que impide al
  Worker importarlo sigue en verde.
- La semilla sale de `crypto.getRandomValues` en cada carga y los tiempos no dependen de nada
  externo.
- **No genera visitantes** (T29) y nada de lo que enseña se presenta como real: el aviso de
  "actividad inventada" está siempre a la vista y también en el registro.
