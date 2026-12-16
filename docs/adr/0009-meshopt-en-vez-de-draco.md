# ADR 0009: Compresión de modelos con meshopt y texturas WebP, no Draco

- **Estado:** Aceptada
- **Fecha:** 2026-12-16

## Contexto

Las oficinas usan modelos glTF de Kenney (Furniture Kit y Mini Characters). Hay que
comprimirlos para cargar rápido, sin romper el presupuesto de rendimiento ni la CSP. Todos
los modelos de cada pack comparten una única textura `colormap.png`.

## Decisión

- Pipeline con gltf-transform: `dedup`, `prune`, `weld`, **meshopt** (`EXT_meshopt_compression`)
  y texturas **WebP**.
- **Un GLB por preset** con todos sus modelos, que comparten material y textura. Así
  hay una sola petición, un solo material y el instanciado sale barato.
- Un manifiesto por preset con la lista de modelos y su bounding box, para centrar el
  pivote sin recalcularlo en el cliente.

## Alternativas consideradas

- **Draco**: comprime algo más la geometría, pero su decodificador WASM pesa cientos de KB
  y se suele servir desde una CDN externa (la CSP lo impediría). El de meshopt pesa pocos
  KB, decodifica más rápido y también soporta animaciones.
- **KTX2/Basis**: tiene sentido con texturas grandes. Aquí hay un único colormap pequeño
  y el transcoder pesaría más que la textura.

## Consecuencias

- El decodificador meshopt usa WebAssembly, así que la CSP necesita `'wasm-unsafe-eval'`
  en `script-src` (ADR 0010). No hace falta `'unsafe-eval'`.
- No se usan los workers del decodificador (`useWorkers`), para no necesitar
  `worker-src blob:`.
