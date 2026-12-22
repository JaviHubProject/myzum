# ADR 0031: ciudad en anillos, con el CV en el centro

- **Estado:** Aceptada. La pidió el Director el 2026-12-22, en el chat
- **Fecha:** 2026-12-22
- **Hito:** M6a. Cambia la planta de la ciudad del ADR 0024

## Contexto

La ciudad eran muelles rectos inspirados en Canary Wharf. El Director quiere conservar esas torres
sobre una planta como la de la Atlántida, en anillos de tierra y agua, que crezca con los proyectos,
y un proyector en el centro que enseñe su CV girando, también en la vista de tarjetas. Un CV en una
página pública es, además, el dato más personal que ha tenido Myzum.

## Decisión

**La planta.** Una isla en el centro y tres anillos donde caben 8, 16 y 26 torres, que son los 50
proyectos del límite. Se llenan de dentro afuera: añadir uno no saca a nadie de su anillo. Cada
torre se gira para dar la espalda al centro, y su oficina con ella. Alrededor, un último anillo de
edificios bajos y sin nombre.

**El CV.** `page.cv`, opcional: titular, presentación, experiencia, formación y habilidades.

- **No hay campos para teléfono, dirección, correo, foto ni fecha de nacimiento**, y el esquema
  rechaza los que no conoce. Para contactar están los enlaces (ADR 0026).
- **Escritos dentro de un texto sí caben.** Antes de publicar se enseña el CV entero y se avisa si
  algo parece un correo o un teléfono. Avisa, no bloquea: es su CV y decide su dueño.
- Sale en los tres modos, también en "seguro": lo ha escrito su dueño y no es actividad.
- Las fechas son un año o un año y un mes, nunca un día.
- Sale por la misma lista blanca que lo demás, campo a campo.

**El PDF.** El Director quiere su CV de verdad, para leerlo y descargarlo. En el sitio personal es
`local/<nombre>.cv.pdf`, junto a su `.myzum.yaml`.

- **No se publica el archivo original, sino uno nuevo:** una imagen de cada página, pintada con
  Poppler, y debajo el texto invisible, como en un documento escaneado. Del original no pasa nada
  más: ni código, ni adjuntos, ni metadatos, ni fotos con su ubicación o su parte recortada, ni
  versiones anteriores. A cambio, los enlaces de dentro dejan de ser pulsables.
- **El texto se conserva** porque los programas que filtran candidaturas leen el texto del PDF, no
  la imagen. Puede traer algo tapado en la página, así que `site:build` lo enseña entero, leído del
  archivo que se va a publicar, antes de preguntar. Si no se puede leer, se para.
- Se rechaza si pesa más de 3 MB, pasa de 4 páginas, tiene contraseña o `pdfinfo` ve código.
- Si lleva un correo o un teléfono se avisa antes de preguntar. No se bloquea: decide su dueño.
- Las direcciones, `/cv/<slug>/cv.pdf` y `/cv/<slug>/<página>.png`, salen del slug y de un número;
  nadie las escribe. El PDF va siempre como descarga, y lo que se lee en la web son imágenes.

**Cómo se enseña.** Con PDF, el holograma y la ficha enseñan el PDF, y lo escrito queda en el modo
texto. Sin PDF, el holograma lleva lo justo y es decorativo. Quien quiera leerlo pulsa el
proyector o el botón "Ver mi CV" y lo abre como texto. En el modo texto está siempre. El
holograma se pinta en un lienzo: lo escrito por el dueño nunca llega a ser HTML.

## Alternativas consideradas

- **Volver a dibujarlo con `pdftocairo`:** fue la primera versión. Conserva el texto tapado sin
  avisar y puede dejar las fotos con sus bytes originales, ubicación incluida.
- **Publicar el PDF tal cual:** puede llevar metadatos, código o versiones anteriores con datos ya
  borrados.
- **Pintar el PDF en el navegador de quien visita:** otra dependencia grande y otro analizador
  expuesto, para algo que se puede hacer una vez antes de publicar.
- **Girar solo la torre y no su oficina:** el suelo de la oficina sobresalía por las esquinas.
- **Repartir los proyectos entre todos los anillos:** más vistoso con pocos, pero añadir uno movería
  a los demás de sitio.

## Consecuencias

- Con dos o tres anillos el proyector crece, para que las torres de fuera no lo tapen.
- Cambiar de idioma vuelve a montar la ciudad, porque el holograma lleva texto.
- El campo es nuevo dentro de la versión 1 de la config: si se guarda y se vuelve a un
  Worker anterior, ese Worker no lo conoce y la página da 404 hasta volver a subir de versión.
- El enlace `cv` puede llevar a un PDF con datos de contacto. Eso lo controla quien lo sube.

## Cómo se comprueba

- `packages/shared/test/cv.test.ts`: los campos de contacto se rechazan, y se avisa de los que van
  dentro de un texto.
- `tools/site/test/site.test.ts`: se enseña todo el texto antes de publicar.
- `tools/site/test/document.test.ts`: la copia no lleva código ni datos del archivo, el texto
  tapado se enseña y lo recortado no pasa. Las partes que
  necesitan Poppler solo se ejecutan donde está instalado; la CI puede no tenerlo.
- `apps/worker/test/site.test.ts`: rutas del CV, tipos y descarga.
- `packages/engine/test/district.test.ts`: de 1 a 50 torres, sin pisarse, en tierra firme y sin
  cambiar de anillo.
- `apps/worker/test/public-route.test.ts`: solo sale lo de la lista blanca.
- `apps/web/e2e`: se abre desde la ciudad y se cierra con el teclado.
