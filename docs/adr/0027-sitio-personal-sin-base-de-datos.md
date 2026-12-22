# ADR 0027: sitio personal sin base de datos

- **Estado:** Aceptada
- **Fecha:** 2026-12-22
- **Hito:** M4b

## Contexto

Sin login (M6) ni editor (Fase 1.5) no hay forma de meter una página en producción: la siembra
es solo de desarrollo, a propósito (ADR 0016). Pero quien quiere publicar **su** portfolio no
necesita cuentas, D1 ni Durable Objects: necesita que lo que ha escrito en su archivo se vea.

## Decisión

Un segundo modo de desplegar Myzum, el **sitio personal**:

- `pnpm site:build` lee tus `local/*.myzum.yaml`, los valida y escribe el resultado de
  `projectPublicPage`, **la misma proyección que usa el servidor**, en
  `dist/pages/<slug>.json`. Los proyectos ocultos, los orígenes y tu login se quedan en
  tu equipo: ni siquiera se suben.
- `src/site-entry.ts` es otro punto de entrada del Worker: las mismas cabeceras, la misma lista
  blanca de Host y el mismo HTML, y `GET /api/p/:slug` lee ese archivo. `/` lleva a la página de
  `HOME_SLUG`.
- **Sin D1, sin Durable Objects, sin secretos y sin ninguna ruta de escritura.** Su config es
  `wrangler.site.jsonc`; la de la plataforma completa no cambia.
- `pnpm site:deploy` compila, pide confirmación enseñando qué se publica, despliega y ajusta
  `ALLOWED_HOSTS` a la dirección que devuelve Cloudflare. Usa la sesión de `wrangler login` de
  quien lo ejecuta: Myzum no ve ni guarda credenciales.

## Alternativas consideradas

- **Sembrar la D1 de producción con un token:** una ruta de escritura sin sesión en internet,
  justo lo que evita el ADR 0016.
- **Página estática en otro servicio:** perdería la CSP con host, la lista blanca de Host y el
  mismo código que se probará después.
- **Esperar al login:** el portfolio no serviría hasta M6.

## Consecuencias

- Para cambiar algo hay que volver a desplegar.
- No hay actividad en directo: eso necesita la plataforma completa (M5 y M6). El archivo de
  configuración es el mismo, así que pasar de uno a otro no obliga a reescribir nada.
- **Solo el primer despliegue** se sube cerrado (todo da 421), porque aún no se sabe la
  dirección. Después se recuerda, y actualizar no corta el servicio.
- `/p/<slug>` lleva el título y la descripción de esa página en su HTML, para las vistas previas
  al compartir. A diferencia de la plataforma (ADR 0025), el HTML sí dice qué páginas existen;
  aquí son todas del mismo dueño y todas públicas.
- Las páginas están fuera de `/assets/`, así que solo salen a través del Worker.

## Cómo se comprueba

- `apps/worker/test/site.test.ts`: mismas cabeceras y mismos 404 que la plataforma, y ningún
  método de escritura.
- `tools/site/test/site.test.ts`: canarios en lo que se escribe, y el bundle del sitio no lleva
  D1, Durable Objects ni nada de desarrollo.
