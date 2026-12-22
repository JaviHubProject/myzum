# Resumen de M3a: la simulación, a la vista

- **Cerrado:** 2026-12-22
- **PRs:** #46, #47 y #48 (correcciones de la auditoría de M4b y M3a)

## Qué se hizo

| PR  | Qué incluye                                                                                     |
| --- | ----------------------------------------------------------------------------------------------- |
| #46 | `packages/simulator`: cinco historias inventadas, con semilla, que generan `MyzumEvent` válidos |
| #47 | La ciudad y las oficinas reaccionan, registro de actividad y botones para provocar historias    |

## Decisiones clave

- Se amplía M3a con la interfaz: la oficina ya existía y un generador que no se ve no cumple
  "cada hito termina en algo que se puede ver".
- La simulación usa el mismo camino que usarán los eventos reales (`signalFromVisitorEvent`), así
  que M5 solo tiene que cambiar de dónde salen.
- El estado de un proyecto se dice con color **y** con texto.

## Hallazgos de seguridad

Auditoría de cierre de M4b y M3a juntas: ningún crítico, dos importantes y seis menores.

| Hallazgo                                                                       | Quién lo detectó    | Corrección                                       | Test que lo fija                       |
| ------------------------------------------------------------------------------ | ------------------- | ------------------------------------------------ | -------------------------------------- |
| **Importante:** en móvil apaisado desaparecía el aviso de simulación           | Auditoría de cierre | En simulación no se esconde nunca                | `apps/web/e2e/web.e2e.ts`              |
| **Importante:** un proyecto de repo privado se publicaba sin permiso explícito | Auditoría de cierre | La proyección exige `privateOptIn`               | `public-route.test.ts`, `site.test.ts` |
| Al salir de la simulación quedaban luces y agentes en marcha                   | Auditoría de cierre | Todo vuelve al reposo                            | `agent.test.ts`                        |
| `site:deploy` podía dar por buena una dirección antigua                        | Auditoría de cierre | Compara la dirección y para                      | Sin test automático                    |
| El Worker podía pisar otro llamado `portfolio`                                 | Auditoría de cierre | `myzum-portfolio`, y se avisa                    | Sin test automático                    |
| La regla de ESLint no ve un `import()` del simulador                           | Auditoría de cierre | Test sobre los bundles; regla en `docs/DEUDA.md` | `bundle.test.ts`, `site.test.ts`       |
| El enrutado del sitio personal no tenía test                                   | Auditoría de cierre | El mismo test para las dos configuraciones       | `build.test.ts`                        |
| Luces en verde sin tener datos                                                 | Auditoría de cierre | Color neutro sin actividad                       | Sin test automático                    |

## Lecciones

- La auditoría de cierre volvió a encontrar cosas que los tests en verde no veían, y las dos
  importantes eran del producto, no del código: un aviso que faltaba y un valor por defecto.

## Deuda técnica que queda

- Al añadir sockets (M5), elegir simulación tiene que pedir ese modo al servidor
  (`docs/DEUDA.md`).
