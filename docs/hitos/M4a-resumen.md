# Resumen de M4a: el front que se puede ver

- **Cerrado:** 2026-12-22
- **PRs:** #36, #40, #41, #42 y #43 (plan en #34; prototipos en #33 y #35)

## Qué se hizo

| PR  | Qué incluye                                                                                          |
| --- | ---------------------------------------------------------------------------------------------------- |
| #36 | Página pública en modo texto, servida por el Worker con la CSP de producción                         |
| #40 | Tarjetas en círculo, cabecera, modos de visita, gestos y teclado                                     |
| #41 | `engine/three`: oficinas en 3D, con agentes que caminan con A\* y se sientan en su silla             |
| #42 | La ciudad: una torre por proyecto, de 1 a 50, y zoom continuo hasta dentro                           |
| #43 | La web en un Chrome de verdad en la CI, página de ejemplo con seis proyectos y capturas en el README |

## Decisiones clave

- Lobby con dos vistas, ciudad por defecto → ADR 0024.
- El HTML sale del Worker y `/assets/*` se sirve directo → ADR 0025.
- Las texturas de los modelos se cargan como imagen y no con `fetch(blob:)`, para no abrir
  `connect-src` en la CSP.
- `playwright-core` en vez de `playwright`: la CI usa el Chrome del runner y no descarga nada.

## Hallazgos de seguridad

| Hallazgo                                                                | Quién lo detectó    | Corrección                                               | Test que lo fija              |
| ----------------------------------------------------------------------- | ------------------- | -------------------------------------------------------- | ----------------------------- |
| La CI no abría ninguna oficina con la CSP de producción                 | Auditoría de cierre | Modelos de mentira generados al vuelo                    | `apps/web/e2e/web.e2e.ts`     |
| Un modo desconocido habilitaba todos los modos                          | Jefe                | Lista vacía si no se conoce                              | `apps/web/test`               |
| Expresión regular de un test que no veía `<SCRIPT>` en mayúsculas       | CodeQL              | Comprobación sin distinguir mayúsculas                   | `apps/web/test/build.test.ts` |
| Los 404 de `/assets/app` podían quedar guardados un año en el navegador | Revisor (#36)       | Un día de caché                                          | `apps/web/test/build.test.ts` |
| El aviso de simulación prometía de más si la elige quien mira           | Auditoría de cierre | Texto distinto; lo que falta, en `docs/DEUDA.md` para M5 | `apps/web/test`               |

## Presupuesto

| Qué                                      | Tope   | Al cerrar |
| ---------------------------------------- | ------ | --------- |
| Descarga inicial, sin 3D (comprimida)    | 70 kB  | ~47 kB    |
| Three.js y el código 3D (comprimido)     | 250 kB | ~185 kB   |
| Modelos                                  | 1,5 MB | ~0,7 MB   |
| Fluidez: 60 fps en portátil, 30 en móvil | —      | Sin medir |

## Lecciones

- Los tests en navegador encontraron fallos que ningún otro test veía: la cabecera que se salía
  en móviles estrechos y las texturas bloqueadas por la CSP.
- Fusionar un PR detrás de otro obliga a rebasar cada vez, porque `main` exige rama al día.
  Conviene no abrir más de dos a la vez.

## Deuda técnica que queda

- **La fluidez no está medida en equipos reales:** el entorno del agente no tiene GPU. Se cierra
  con una prueba en un portátil y un móvil del Director.
