# Assets

Myzum usa **solo assets CC0 de [Kenney](https://kenney.nl)** (Furniture Kit y Mini
Characters), más objetos procedurales generados por código. No se usan assets de Habbo ni
de terceros con licencias restrictivas.

## 1. Obtener los packs: `pnpm assets:fetch`

Los zips originales **no se versionan** (`vendor/` está en `.gitignore`). Su SHA-256 está
fijado en [`tools/assets/assets.lock.json`](../tools/assets/assets.lock.json).

1. Si el zip está en `vendor/kenney/`, se verifica su hash. Si no coincide, el comando
   falla **sin tocar el archivo**.
2. Si falta, se descarga **solo si** hay una URL https: `url` del lockfile o la variable
   `MYZUM_ASSETS_MIRROR` (una carpeta https con los zips por nombre). La descarga tiene un
   tamaño máximo, se escribe primero en `.assets-cache/` y solo pasa a `vendor/` si el hash
   coincide.
3. Kenney no ofrece una URL de descarga estable (el enlace se genera en la web), así que
   `url` es `null` y el comando explica cómo descargarlo a mano.

| Pack                | Página                                   | Archivo esperado                           |
| ------------------- | ---------------------------------------- | ------------------------------------------ |
| Furniture Kit 2.0   | https://kenney.nl/assets/furniture-kit   | `vendor/kenney/kenney_furniture-kit.zip`   |
| Mini Characters 2.0 | https://kenney.nl/assets/mini-characters | `vendor/kenney/kenney_mini-characters.zip` |

**Por qué fijar el hash:** si alguien sustituye el zip (en tu disco, en un mirror o en la
web de origen), el pipeline se niega a usarlo. Es la misma idea que un lockfile de npm,
aplicada a binarios.

Para CI se puede publicar un mirror propio: CC0 permite redistribuir. Por ejemplo, como
asset de una release del repo. Se decidirá en M8.

## 2. Optimizar: `pnpm assets:build`

Cada preset declara los modelos que necesita en
`packages/engine/presets/<preset>.assets.json`. El pipeline (ADR 0009):

1. Extrae del zip **solo** esas entradas, con ids validados para no permitir path
   traversal.
2. Mobiliario: une los modelos de serie en **un `furniture.glb`** por preset, con un nodo raíz
   por modelo con su id, y el resto del catálogo en `catalogue.glb` (ADR 0047).
3. Personajes: un GLB por personaje, conservando **solo** las animaciones declaradas
   (`idle`, `walk`, `sprint`, `sit`, `interact-right`, `emote-yes`, `emote-no` y
   `static`).
4. gltf-transform: `dedup` → `prune` → `weld` → texturas **WebP sin pérdida** (el
   colormap es una paleta) → **meshopt** → `unpartition`.
5. Escribe `manifest.json` con las bounding boxes y el SHA-256 de cada archivo.

Resultado actual del preset `web-app`:

| Archivo                      | Tamaño     | Original                    |
| ---------------------------- | ---------- | --------------------------- |
| `furniture.glb` (39 modelos) | 150 KB     | ~1,9 MB en 140 GLB del pack |
| `catalogue.glb` (56 modelos) | 313 KB     |                             |
| `characters/*.glb` (18)      | ~85 KB c/u | ~239 KB c/u                 |
| `accessories/*.glb` (2)      | 6–7 KB     |                             |

La salida va a `apps/web/public/assets/kenney/` (ignorada por git) y se carga **de forma
perezosa** al entrar en una oficina: no cuenta para el presupuesto de 300 KB del hub.

### Pivote centrado

Los modelos de Kenney tienen el origen en una esquina. El motor envuelve cada modelo en un
grupo desplazado por el centro de su bounding box (leído del manifiesto), para colocar y
rotar por el centro.

## 3. Licencias: `pnpm assets:check`

Recorre el repo (sin `node_modules`, `vendor`, `dist`, `local`…) y busca imágenes, modelos,
fuentes y audio, además de los **glTF en JSON** (detectados por contenido), como los de
`prototipos/`. Cada archivo debe casar con un glob de la tabla de
[ASSETS_LICENSES.md](../ASSETS_LICENSES.md), con autor, origen y una licencia permitida
(`CC0-1.0`, `MIT`, `OFL-1.1`, `CC-BY-4.0`). Si no, **el CI falla**.

### Añadir un asset

1. Comprueba que su licencia está en la lista permitida.
2. Si viene de un pack, añádelo al lockfile con su SHA-256 y al `.assets.json` del preset.
3. Añade la fila a `ASSETS_LICENSES.md` (y a `CREDITS.md` si la licencia pide crédito).
4. `pnpm check`.

## Huecos reservados

Habrá dos modelos propios en el futuro: un **oso** (agente de seguridad) y una **libélula**
(observabilidad, vuela). Mientras no existan, se usa un Mini Character con un accesorio
distintivo: `shield-round` para seguridad y `aid-glasses` para observabilidad.
