# Límites del plan gratuito

Requisito duro: **desplegar Myzum cuesta 0 €.** Todo cabe en el plan Workers Free de
Cloudflare. Cifras verificadas en la documentación oficial el 2026-12-16. Los contadores
diarios se reinician a las 00:00 UTC.

## Cifras

| Recurso                | Límite Free                                                           | Cómo lo usa Myzum                                            |
| ---------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------ |
| Peticiones al Worker   | 100.000/día                                                           | API, `/ws`, `/auth`, `/webhooks`                             |
| CPU por petición       | 10 ms                                                                 | Webhooks con extracción de lista blanca (ADR 0011)           |
| Subpeticiones          | 50 por invocación                                                     | Sincronización inicial con la API de GitHub                  |
| **Static assets**      | **gratis e ilimitados**                                               | Código, fuente y modelos (`/assets/*`): no invocan el Worker |
| Durable Objects        | solo SQLite; 100.000 peticiones/día; 13.000 GB-s/día                  | Un `PageDO` por página                                       |
| Almacenamiento DO      | 5 GB en total                                                         | Config + historial de eventos con retención                  |
| Filas SQLite (DO y D1) | 5 M leídas y 100.000 escritas al día                                  | Las visitas no escriben                                      |
| WebSocket entrante     | 20 mensajes = 1 petición                                              | Solo emotes, con límite de frecuencia                        |
| WebSocket saliente     | gratis                                                                | Eventos y presencia hacia los visitantes                     |
| D1                     | 10 bases, 500 MB cada una, 5 GB en total, 50 consultas por invocación | Índice global: cuentas, slugs, enlaces, sesiones             |
| Queues                 | 10.000 operaciones/día                                                | No se usa (ADR 0011)                                         |

## Principios de diseño

- **Lo pesado no gasta cuota.** `/assets/*` (código, fuente, modelos) se sirve sin invocar el
  Worker. El HTML sí pasa por él, porque lleva la CSP con el host (ADR 0025): cada visita
  cuesta dos peticiones, el HTML y los datos. Son 50.000 visitas al día.
- **CV en PDF.** Sus páginas también pasan por el Worker, una petición cada una (4 como mucho).
  Con proyector se pide la imagen que gira; las de la ficha, solo al abrirla (ADR 0031).
- **Tiempo real hacia el cliente.** Los mensajes salientes son gratis y los WebSockets
  hibernan sin gastar duración (ADR 0006).
- **Las visitas no escriben en D1** y no hay contadores de visitas por petición.
- **CPU acotada.** Firma HMAC nativa, parseo único y zod solo sobre objetos pequeños.
- **Retención.** El historial de eventos se limita por página (180 días o N filas) y se
  compacta a agregados diarios.

## Degradación al acercarse a los límites

Cada `PageDO` lleva sus propios contadores diarios (peticiones, mensajes entrantes y
sockets).

| Situación                             | Comportamiento                                                                                                                                                                            |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Uso normal                            | WebSocket en directo                                                                                                                                                                      |
| Página cerca de su presupuesto diario | Los visitantes nuevos reciben **snapshot por polling** (`/api/p/:slug/snapshot`, caché de 60 s) y la recepción se desactiva                                                               |
| Demasiados sockets en una página      | Los nuevos pasan a polling; los existentes siguen                                                                                                                                         |
| Cuota diaria de la cuenta agotada     | Las rutas del Worker responden 429. Quien ya tenía la página abierta la conserva y ve "no se ha podido cargar" al reintentar; las visitas nuevas no entran hasta las 00:00 UTC (ADR 0025) |
| Simulación                            | No depende del servidor: funciona aunque la API no responda, si la config está en caché                                                                                                   |

La implementación y los umbrales concretos llegan en los hitos M5 y M8. Este documento se
ampliará entonces con los valores y cómo vigilarlos (`wrangler tail` y las analíticas del
dashboard).

## Si necesitas más

Una instancia autoalojada en tu propia cuenta de Cloudflare tiene sus propios límites
gratuitos. El plan de pago de Workers multiplica todos los límites, pero no es necesario
para una instancia personal.
