# Resumen de M6a y M6b: tu cuenta, GitHub de verdad y vecinos

- **Cerrado:** 2026-12-27, a falta del estreno real de la plataforma, que hace el Director
- **PRs:** M6a, #51 a #59 y #61. M6b, #62 a #70 y el del cierre

## Qué se hizo

| PR       | Qué incluye                                                                                     |
| -------- | ----------------------------------------------------------------------------------------------- |
| #51–#54  | Entrar con GitHub por invitación, aspecto de edificios y personajes, y tu página en el servidor |
| #55–#57  | Ciudad en anillos con el CV en el centro, y el editor visual                                    |
| #58, #59 | El editor en tu equipo, publicar con un botón y actualizaciones automáticas                     |
| #61, #70 | Lo que salió al mirar la web publicada, en ordenador y en móvil                                 |
| #63      | Eventos reales por webhooks firmados                                                            |
| #64      | El servicio compila como mucho una vez por hora                                                 |
| #65, #66 | Códigos de invitado y directo por WebSocket, en el servidor y en la web                         |
| #67      | CV en PDF para cualquier cuenta                                                                 |
| #68      | Explorar, favoritas, denuncias, moderación, privacidad y límites                                |
| #69      | Puesta en marcha de la plataforma con dos botones                                               |

## Decisiones clave

- La GitHub App no usa su clave privada: todo llega firmado → ADR 0034.
- Quien visita no ve nada real sin un código de su dueño → ADR 0035.
- El PDF del CV no llega al servidor: lo convierte el navegador de su dueño → ADR 0036.
- Salir en Explorar es una decisión, y el registro va por invitación → ADR 0037.
- Las claves van de GitHub a Cloudflare sin tocar el disco → ADR 0038.

## Hallazgos de seguridad

Cinco revisiones de PR y una auditoría de cierre. Los de cada PR están en su descripción. Los más serios:

| Hallazgo                                                                               | Quién lo detectó    | Corrección                             | Test que lo fija     |
| -------------------------------------------------------------------------------------- | ------------------- | -------------------------------------- | -------------------- |
| Borrar la cuenta y volver devolvía una página retirada                                 | Revisor (#68)       | Veto de un año                         | `neighbours.test.ts` |
| Un reinicio a destiempo dejaba la plataforma sin claves para siempre                   | Revisor (#69)       | Se detecta y se puede crear otra App   | `platform.test.ts`   |
| Quitar a alguien se deshacía si la subida fallaba                                      | Revisor (#69)       | La decisión se apunta antes de subirla | `platform.test.ts`   |
| Con el tope del día gastado, quitar el CV decía que sí y no lo quitaba                 | Auditoría de cierre | Quitar no tiene tope                   | `cv.test.ts`         |
| Un repo que pasa a privado podía seguir viéndose si fallaba el índice o sin invitación | Auditoría de cierre | Primero la página, y siempre           | `webhook.test.ts`    |
| Un desconocido podía gastar los avisos del día de otra persona                         | Auditoría de cierre | Tope aparte y menor                    | `webhook.test.ts`    |
| Si fallaba el sitio personal, la plataforma se quedaba sin parches                     | Auditoría de cierre | Los dos despliegues van por separado   | `auto.test.ts`       |

## Lecciones

- Otra vez, la auditoría de cierre encontró lo que las revisiones por PR no podían ver: los fallos entre
  módulos. Tres de los cuatro eran un tope o un orden de escritura puesto en un PR que afectaba a otro.
- El recorrido completo en Chrome, con un GitHub simulado, detectó fallos de interfaz con los tests en
  verde. Merece la pena desde el primer PR.

## Deuda técnica que queda

- El estreno con cuentas reales de Cloudflare y GitHub está sin probar.
- Topes por persona antes de abrir una instancia a mucha gente, y lo demás en `docs/DEUDA.md`.
