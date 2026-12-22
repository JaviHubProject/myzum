# Créditos

## Modelos 3D

- **Furniture Kit 2.0** y **Mini Characters 2.0**, de [Kenney](https://www.kenney.nl),
  bajo licencia [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). CC0 no
  exige atribución, pero agradecemos a Kenney su trabajo. Si este proyecto te resulta útil,
  considera [apoyarle](https://kenney.nl/donate).

Los objetos procedurales (racks, cinta de builds, caja fuerte, baliza de alarma) se generan
por código en `packages/engine` y forman parte del proyecto (MIT).

## Tipografía

- **Outfit**, de Rodrigo Fuenzalida y The Outfit Project Authors, bajo
  [SIL Open Font License 1.1](apps/web/public/assets/fonts/OFL.txt). Se sirve recortada a los
  caracteres latinos y en WOFF2. Original: `ofl/outfit/Outfit[wght].ttf` de
  [google/fonts](https://github.com/google/fonts), SHA-256
  `fc7287273e66929776e2ba54f144fe699080bec29f61bf649d70d871468aeade`.

  El archivo servido (`apps/web/src/fonts/outfit-latin.woff2`, SHA-256
  `44e62b9580d328afe1e2800a86bfc838fb76f7b200b3de460d61b66f7b4cd92d`) sale de ese original con
  fonttools 4.67.0:

  ```bash
  pyftsubset Outfit.ttf --flavor=woff2 --no-recalc-timestamp --output-file=outfit-latin.woff2 \
    --unicodes=U+0020-007E,U+00A0-017F,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2022,U+2026,U+20AC,U+2190,U+2192,U+2212
  ```

## Marca

- Nombre, logo e icono de Myzum: Javier Conde. Marca reservada, fuera de la licencia MIT
  (ver [TRADEMARK.md](TRADEMARK.md)).

El detalle por archivo está en [ASSETS_LICENSES.md](ASSETS_LICENSES.md).
