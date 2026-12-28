# ADR 0042: Rellenar un edificio con los datos de su repo

- **Estado:** Aceptada. Amplía la ADR 0040.
- **Fecha:** 2026-12-28
- **Amenazas:** T16, T17, T61.

## Contexto

Al construir desde la lista de repos públicos, el edificio sale con su descripción y sus tecnologías. Al asociar
un repo a un edificio que ya estaba, no salía nada, y de los privados Myzum solo sabía el nombre. El Director
espera que se rellene solo, salas incluidas (2026-12-28, en el chat).

## Decisión

1. **Al entrar se leen también los repos en los que la persona ha instalado la App**, con el mismo token de un
   solo uso que ya se usaba (ADR 0040). Basta el permiso Metadata, que ya se pedía: sigue sin poder leerse código.
2. **Se guarda poco:** descripción, lenguajes principales, web y qué salas le van. De uno privado, ninguna dirección:
   suelen llevar su nombre. Va en la fila del repo
   (ADR 0034): solo la ve su dueño y se borra al desconectarlo. Si cambia de nombre o de visibilidad, deja de valer.
3. **Se rellena en el editor y nunca pisa lo escrito.** No se publica nada hasta pulsar Guardar. De un repo privado
   no se pone el nombre, y se avisa de que la descripción la verá cualquiera. Al separarlo del edificio, lo que se
   rellenó se va con él o, si no se sabe qué era, el edificio se oculta (T16).
4. **Las salas se proponen por los lenguajes,** que es lo único que se sabe sin leer el código, y solo si nadie ha
   tocado la oficina.
5. **Al dar permiso en GitHub, su pestaña pasa por la entrada**, que no pregunta nada a quien ya había entrado, y
   acaba en el aviso de que ya está. Así los datos están listos al volver.

6. **Al entrar, si la lista está entera, lo que ya no esté conectado se borra**, también del historial de la página:
   un aviso de GitHub ha podido perderse.

## Alternativas consideradas

- **Leerlos de los avisos de GitHub:** no llegan hasta que pasa algo, y obliga a copiar más campos (ADR 0011).
- **Un token de instalación:** exige guardar la clave privada de la App.

## Consecuencias

- Entrar hace hasta 15 consultas más a GitHub, en paralelo y con cuatro segundos de tope para todas. Si no llegan,
  se entra igual y el editor ofrece traerlos.
- Los lenguajes se leen de los 12 primeros repos conectados; del resto, solo el principal.
- Un aviso que llega en los segundos en que se están leyendo puede quedar pisado hasta la siguiente entrada. Solo
  afecta a lo que ve el dueño.
