# ADR 0010: CSP estricta con Trusted Types y sin sumideros de HTML

- **Estado:** Aceptada (la compatibilidad con Trusted Types se verifica en el MVP, M4)
- **Fecha:** 2026-12-16

## Contexto

Myzum muestra contenido escrito por usuarios (textos de la página, nombres de proyectos y
de visitantes no verificados) a cualquier persona con el enlace. Un XSS permitiría robar
la sesión del dueño o saltarse la redacción por modo. Las oficinas usan Three.js, que
carga texturas embebidas en GLB y el decodificador WASM de meshopt.

## Decisión

Cabecera que el Worker envía en todas las respuestas HTML (`<host>` sale de la petición):

```
default-src 'self';
script-src 'self' 'wasm-unsafe-eval';
style-src 'self';
img-src 'self' blob: data:;
font-src 'self';
connect-src 'self' wss://<host>;
object-src 'none';
base-uri 'none';
form-action 'self';
frame-ancestors 'none';
upgrade-insecure-requests;
require-trusted-types-for 'script';
trusted-types 'none';
```

- `'wasm-unsafe-eval'`: permite compilar WebAssembly (meshopt) **sin** permitir `eval`.
- `img-src blob: data:`: GLTFLoader crea `blob:` URLs para las texturas embebidas en GLB.
- `wss://<host>` explícito: algunos navegadores no incluyen `wss:` del mismo origen en
  `'self'`. En local, `ws://localhost:<puerto>`.
- `trusted-types 'none'`: no creamos ninguna política, así que cualquier asignación de
  cadena a un sumidero de HTML o de script falla en el navegador.
- En el código: prohibidos `innerHTML`, `outerHTML`, `insertAdjacentHTML`,
  `document.write` y `eval` (ESLint). El DOM se construye con el helper `h()`
  (`createElement` + `textContent`). Las transformaciones del carrusel usan
  `element.style` (CSSOM), que `style-src` no bloquea.
- Outfit se autoaloja (`font-src 'self'`). No hay peticiones a Google Fonts ni a CDNs,
  así que la IP de los visitantes no llega a terceros.
- Además: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
  `Cross-Origin-Opener-Policy: same-origin`, `Permissions-Policy` restrictiva y HSTS
  cuando haya dominio propio.

## Implementación (M2)

- El host de `connect-src` sale de una lista blanca (ADR 0014); por http (solo en
  desarrollo local) se usa `ws://` y se omite `upgrade-insecure-requests`, que
  rompería el servidor local.
- HSTS (`max-age=31536000`, sin `includeSubDomains` ni `preload` hasta tener dominio
  propio estable) solo se envía por https y en el host de `HSTS_HOST`.
- Se añaden `Cross-Origin-Resource-Policy: same-origin` y `X-Frame-Options: DENY` como
  defensa en profundidad para navegadores antiguos (equivale a `frame-ancestors 'none'`).
- Todas las respuestas del Worker llevan las cabeceras, también 404, 421 y 500; los tests
  comparan la CSP literal de este ADR. `/assets/*` no pasa por el Worker y lleva las suyas
  (ADR 0025).

## Verificación (M4a, hecha)

La hace `pnpm test:e2e` en cada PR: abre la ciudad y una oficina con la CSP de producción,
con modelos que llevan meshopt y textura incrustada, y falla con una sola violación.

- Cargar las oficinas con la CSP de producción y `require-trusted-types-for 'script'`, y
  comprobar en la consola que no hay violaciones (test automatizado con el informe
  `securitypolicyviolation`).
- Comprobar si `ImageBitmapLoader` de GLTFLoader hace `fetch()` de las `blob:` URLs. **Sí lo
  hace** (three 0.187, M4a), pero no hace falta `connect-src blob:`: `packages/engine` cambia
  ese cargador por `TextureLoader`, que usa `<img>` y ya está permitido en `img-src`. La CSP
  no se toca.
- **Si una dependencia rompe Trusted Types**, se documentará aquí el motivo exacto (qué
  sumidero, qué versión) **antes** de relajar la política, y se preferirá una política
  con nombre y lista blanca (`trusted-types myzum-x`) antes que retirar la directiva.

## Alternativas consideradas

- **CSP con nonces**: útil si hubiera scripts inline, pero no los hay. Todo es `'self'`.
- **Sanear HTML con DOMPurify**: añade una dependencia y superficie de ataque, cuando no
  necesitamos HTML de usuario en absoluto.

## Consecuencias

- Una clase entera de XSS (inyección por sumideros DOM) queda bloqueada dos veces: en el
  lint y en el navegador.
- Los logos de usuario no pueden ser SVG (son XSS almacenado en potencia): solo PNG o WebP
  validados por magic bytes.
