# Plan de M4b: publicar el portfolio

- **Estado:** aprobado por delegación. El Director pidió el 2026-12-22, en el chat, dejar la
  app utilizable y desplegable, siempre gratis, y que el Jefe pasase las gates en su ausencia.
  Se revisa a su vuelta.

## Qué se podrá ver al terminar

Escribes tus proyectos en `local/<tu-nombre>.myzum.yaml`, ejecutas `pnpm site:deploy` y tu
portfolio queda en `https://myzum-portfolio.<tu-subdominio>.workers.dev`, con enlaces a tu código, a tus
webs y a tus perfiles.

## Entra y no entra

- **Entra:** enlaces y tecnologías por proyecto, enlaces de la página, despliegue de un sitio
  personal sin base de datos, script de despliegue.
- **No entra:** login, editor, varias personas en la misma instancia, eventos (M3a y M6).

## PRs

| PR  | Qué incluye                                                                                                               | Sensible                                    |
| --- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 1   | `links` y `stack` en la config, la proyección pública y las cuatro vistas (ADR 0026)                                      | **Sí:** proyección y entradas externas      |
| 2   | Sitio personal: Worker sin D1 ni Durable Objects que sirve páginas ya proyectadas; `site:build`, `site:deploy` (ADR 0027) | **Sí:** nuevo punto de entrada y despliegue |

**Zonas de control autorizadas:** PR 2, `package.json`, `apps/worker/package.json`,
`tools/site/package.json` y `pnpm-lock.yaml` (solo enlaces entre paquetes del repo). Ninguna
dependencia nueva.

## Límites

- El despliegue lo lanza una persona con su sesión de Cloudflare. El agente lo prepara y lo
  prueba en seco (`--dry-run`), pero no maneja credenciales ni crea recursos.
- Coste: 0 €. Solo Workers Free y archivos estáticos.
