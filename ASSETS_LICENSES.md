# Licencias de los assets

Cada archivo gráfico, 3D, tipográfico o de audio del repositorio, incluidos los que genera
`pnpm assets:build`, debe estar cubierto por una fila de esta tabla. El CI ejecuta
`pnpm assets:check` y **falla** si encuentra un asset sin entrada, una entrada incompleta
o una licencia fuera de la lista permitida: `CC0-1.0`, `MIT`, `OFL-1.1` y `CC-BY-4.0`
(esta última exige crédito en [CREDITS.md](CREDITS.md)). La marca del proyecto
(`assets/brand/`) usa `LicenseRef-Myzum-Trademark`: **no es MIT**, está reservada según
[TRADEMARK.md](TRADEMARK.md), y esa etiqueta solo se acepta en esa carpeta.

Formato: la primera columna es un glob entre comillas invertidas, relativo a la raíz del
repo. Ver [docs/assets.md](docs/assets.md).

<!-- assets:begin -->

| Ruta (glob)                                      | Nombre                                                                                | Autor                      | Licencia                   | Origen                                   |
| ------------------------------------------------ | ------------------------------------------------------------------------------------- | -------------------------- | -------------------------- | ---------------------------------------- |
| `assets/brand/**`                                | Nombre, logo e icono de Myzum (marca reservada)                                       | Javier Conde               | LicenseRef-Myzum-Trademark | [TRADEMARK.md](TRADEMARK.md)             |
| `prototipos/myzum/muebles.json`                  | Furniture Kit 2.0 (convertido a JSON propio)                                          | Kenney (www.kenney.nl)     | CC0-1.0                    | https://kenney.nl/assets/furniture-kit   |
| `prototipos/myzum/personajes.json`               | Mini Characters 2.0 (GLB en JSON, animaciones recortadas)                             | Kenney (www.kenney.nl)     | CC0-1.0                    | https://kenney.nl/assets/mini-characters |
| `prototipos/myzum/Textures/**`                   | Mini Characters 2.0 (textura)                                                         | Kenney (www.kenney.nl)     | CC0-1.0                    | https://kenney.nl/assets/mini-characters |
| `apps/web/public/assets/kenney/*/furniture.glb`  | Furniture Kit 2.0 (optimizado)                                                        | Kenney (www.kenney.nl)     | CC0-1.0                    | https://kenney.nl/assets/furniture-kit   |
| `apps/web/public/assets/kenney/*/catalogue.glb`  | Furniture Kit 2.0 (catálogo)                                                          | Kenney (www.kenney.nl)     | CC0-1.0                    | https://kenney.nl/assets/furniture-kit   |
| `apps/web/public/assets/kenney/*/characters/**`  | Mini Characters 2.0 (optimizado)                                                      | Kenney (www.kenney.nl)     | CC0-1.0                    | https://kenney.nl/assets/mini-characters |
| `apps/web/public/assets/kenney/*/accessories/**` | Mini Characters 2.0, accesorios (optimizado)                                          | Kenney (www.kenney.nl)     | CC0-1.0                    | https://kenney.nl/assets/mini-characters |
| `apps/web/src/fonts/outfit-latin.woff2`          | Outfit variable (recortada a latín y WOFF2)                                           | The Outfit Project Authors | OFL-1.1                    | https://github.com/Outfitio/Outfit-Fonts |
| `docs/img/**`                                    | Capturas con datos de ejemplo (la marca Myzum que se ve está reservada, TRADEMARK.md) | Javier Conde               | MIT                        | Generadas en este repositorio            |

<!-- assets:end -->

## Packs de origen

| Pack                   | Versión | Archivo                      | SHA-256                                                            |
| ---------------------- | ------- | ---------------------------- | ------------------------------------------------------------------ |
| Kenney Furniture Kit   | 2.0     | `kenney_furniture-kit.zip`   | `e67652d0932cee41683f74711c03d3e192a2af9979ef8e6b237711f5482d46b0` |
| Kenney Mini Characters | 2.0     | `kenney_mini-characters.zip` | `add348e98ab9e23d9973c4740ef2c5cceb229c742106aca2d56b30a8f1241bb7` |

Los hashes de referencia están en `tools/assets/assets.lock.json`. Esta tabla es solo
informativa.
