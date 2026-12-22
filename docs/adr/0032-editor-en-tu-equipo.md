# ADR 0032: el editor, también en tu equipo

- **Estado:** aceptada
- **Fecha:** 2026-12-22
- **Amenazas:** T1 (escribir donde no toca), T19 (CSRF), T45 (publicar sin querer) y otra web que
  intente leer o escribir a través del navegador del dueño.

## Contexto

El editor de M6a guarda en la plataforma, que todavía no está desplegada: necesita la GitHub App y
la base de datos. El Director ya tiene en internet su sitio personal (ADR 0027), que sale de
`local/<nombre>.myzum.yaml`, y pidió poder editarlo desde la interfaz.

## Decisión

`node tools/site/src/edit.ts` abre **el mismo editor** sobre ese archivo. Habla la misma API que la
plataforma (`/api/me`, `/api/my/page`, ADR 0030), así que en la web no hay dos editores.

- **Solo escucha en `127.0.0.1`.** Desde otro ordenador se llega con un túnel de SSH, que ya tiene
  su propia autenticación. No hay contraseña, porque no hay red a la que exponerse.
- **Lista blanca de Host:** solo `localhost:8788`, mirando la cabecera tal como llega. Una web ajena
  que apunte su dominio a este equipo recibe un 421 y no lee nada. La dirección nunca se resuelve
  contra el host: una ruta como `//localhost:8788/…` se lo saltaría.
- **Para escribir:** `Origin` exacto y un token nuevo en cada arranque, como en la plataforma.
- **Mismas cabeceras y misma CSP:** usa la base del Worker (`apps/worker/src/base.ts`), no una copia.
- **Los archivos que toca los fija quien lo arranca:** el `.myzum.yaml` y su `.cv.pdf`. Ninguna
  petición puede nombrar otro.
- **No se pierde nada:** el editor firma lo que escribe con su huella. Si al guardar el archivo no
  es el suyo, es que lo has tocado a mano, y se guarda aparte con la fecha (`.a-mano-…`). La versión
  anterior queda en `.anterior`; la del PDF, también. Se escribe entero o nada, y si ha cambiado por otro lado no se pisa.
- **No publica.** Eso sigue siendo `pnpm site:deploy`, que enseña todo y pregunta.

El PDF del CV se sube aquí y pasa por lo mismo que al publicar (ADR 0031). En la plataforma aún no
se puede: hay que decidir dónde guardarlo y cómo pintarlo sin Poppler.

## Consecuencias

- **Riesgo aceptado:** mientras está abierto, cualquier programa del mismo equipo puede leer y
  cambiar tu página, también los de otros usuarios. En un equipo compartido no hay que usarlo.
- Al guardar, el YAML se escribe de nuevo y pierde los comentarios. Quedan en la copia
  `.a-mano-…`.

## Alternativas consideradas

- **Esperar a la plataforma:** deja sin editor a quien ya tiene su web publicada.
- **Escuchar en la red de casa:** más cómodo, pero obliga a inventar otra autenticación.
- **Un botón "Publicar":** publicar algo personal desde una petición web merece su propia decisión.

## Tests que la verifican

- `tools/site/test/edit.test.ts`: origen, token, rutas, versiones y copias; y, con peticiones de
  red de verdad, Host, direcciones preparadas y cuerpos enormes.
