# ADR 0036: El CV en PDF, convertido en el navegador de su dueño

- **Estado:** Aceptada
- **Fecha:** 2026-12-27
- **Lleva a la plataforma:** ADR 0031 (el CV en el proyector)

## Contexto

En el sitio personal, el PDF se convierte en imágenes con Poppler, en el equipo de su dueño. En la
plataforma no hay ese equipo: un Worker tiene 10 ms de CPU y no puede leer un PDF. Guardarlo y servirlo
tal cual sería peor: Myzum repartiría desde su dirección archivos que ha subido cualquiera, con el
código, los adjuntos y los metadatos que llevaran.

## Decisión

1. **El PDF no sale del equipo de su dueño.** Su navegador pinta cada página y lee el texto, con
   `pdfjs-dist`, el lector de Firefox. Se enseña lo que va a salir, con el texto que se podrá copiar y
   el aviso si parece llevar un correo o un teléfono, y solo se sube al aceptarlo.
2. **El servidor no admite PDF.** Entran palabras con su sitio, con un esquema estricto, e imágenes JPEG
   con topes de peso y medidas. De cada imagen se guarda **una copia con solo lo que hace falta para
   pintarla**: ni comentarios, ni datos de la cámara, ni nada escondido detrás. Saltarse la web no sirve
   para alojar otra cosa.
3. **El PDF que se descarga lo monta Myzum** en ese momento, con el mismo código que el sitio personal
   (`flatPdf`): imágenes y texto en hexadecimal, sin nada más. Siempre como descarga.
4. Hasta 4 páginas de 1 MB cada una, en el Durable Object de su página. Se borran al quitarlo y con la
   cuenta.

**La dependencia.** `pdfjs-dist` 6.5.438 (Apache-2.0), fijada y con más de 7 días. Solo se descarga al
elegir un PDF en el editor: quien visita no la carga nunca. Analiza un archivo que ha elegido la propia
persona, en su navegador y dentro de la CSP de siempre, que no se relaja: se usa sin hilo aparte porque
crear un `Worker` por su dirección lo impide Trusted Types. No se instala `@napi-rs/canvas`, el binario
opcional que pide para Node.

## Alternativas consideradas

- **Servir el PDF original como descarga:** lo más fiel, y un sitio donde alojar cualquier cosa.
- **Pintarlo en el navegador de quien visita:** cada visita cargaría el lector, y con un archivo ajeno.
- **Pedir una imagen en vez de un PDF:** sin dependencia, pero se pierde el texto, que es lo que leen los
  programas que filtran candidaturas.

## Consecuencias

- Los enlaces de dentro del PDF dejan de ser pulsables, como en el sitio personal.
- Con un PDF muy raro el resultado puede no ser idéntico. Por eso se enseña antes de subirlo.
- `zod` deja de probar si puede compilar código (`jitless`): saltaba un aviso de la CSP por nada.
- **Riesgo aceptado:** un PDF hecho para atacar al lector correría en la pestaña de quien lo elige, con su
  sesión y dentro de la CSP. Tiene que elegirlo esa persona, y no le llega a nadie más.
