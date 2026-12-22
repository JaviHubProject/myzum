# Resumen de M4b: publicar el portfolio

- **Cerrado:** 2026-12-22, a falta del primer despliegue real, que hace el Director
- **PRs:** #44 y #45. La auditoría de cierre es común con M3a: ver `M3a-resumen.md`

## Qué se hizo

| PR  | Qué incluye                                                                                 |
| --- | ------------------------------------------------------------------------------------------- |
| #44 | Enlaces (código, web, perfiles) y tecnologías en las cuatro vistas                          |
| #45 | Sitio personal sin base de datos: `pnpm site:build`, `pnpm site:login` y `pnpm site:deploy` |

## Decisiones clave

- Los enlaces tienen un tipo de una lista cerrada y no pueden decir una cosa y llevar a otra →
  ADR 0026.
- Se publica solo lo que sale de la misma proyección que usa el servidor → ADR 0027.
- El despliegue lo lanza una persona con su sesión. El agente solo lo ha probado con `--dry-run`
  y con un Wrangler simulado: **el despliegue real está sin probar**.

## Hallazgos de seguridad

| Hallazgo                                                            | Quién lo detectó | Corrección                                       | Test que lo fija                     |
| ------------------------------------------------------------------- | ---------------- | ------------------------------------------------ | ------------------------------------ |
| Un enlace "GitHub" podía llevar a un dominio parecido               | Revisor          | El servicio exige su dominio; el resto lo enseña | `packages/shared/test/links.test.ts` |
| Comprobar un archivo antes de abrirlo (carrera) en `deploy.ts`      | CodeQL           | Se lee directamente y se trata el error          | CodeQL                               |
| Otra expresión regular de test que no veía `<SCRIPT>` en mayúsculas | CodeQL           | Comparación en minúsculas                        | `tools/site/test/site.test.ts`       |

## Deuda técnica que queda

- Confirmar el primer despliegue real y anotar aquí el resultado.
