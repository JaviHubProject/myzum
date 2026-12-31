# ADR 0051: La oficina la propone tu IA

- **Estado:** Aceptada. Amplía los ADR 0045 y 0048.
- **Fecha:** 2026-12-31
- **Amenazas:** T16.

## Contexto

Myzum deduce las salas por las carpetas de un repo público, pero de uno privado no lee nada, y las carpetas no siempre
cuentan qué hace cada parte. Quien sí lo sabe es la IA con la que su dueño trabaja en ese proyecto. El Director pidió que
Myzum y esa IA decidan juntos las salas, que se coloquen solas y que luego él las cambie.

## Decisión

1. **Myzum escribe el mensaje y la IA contesta con un JSON pequeño:** salas, equipo, descripción y tecnologías. Vale
   cualquier IA, también un chat normal, porque solo hay que copiar y pegar.
2. **Al pegar la respuesta se monta al momento** en el borrador. Se puede deshacer y no se publica hasta guardar.
3. **La respuesta es una entrada no confiable.** Se lee en el navegador, con tope de tamaño y lista blanca: solo se
   copian los campos conocidos, limpios de caracteres invisibles y recortados. Lo demás ni se guarda ni se avisa.
4. **No pisa lo que su dueño haya escrito** (descripción y tecnologías) ni quita el comedor y la recepción.
5. **El mensaje pide no contar secretos, clientes ni rutas,** y si el repo es privado, tampoco su nombre. Es una
   petición, no una garantía: por eso su dueño lo revisa antes de guardar.
6. **Myzum no llama a ninguna IA.** No hay claves, coste ni código del proyecto que pase por el servidor.

## Consecuencias

- Los agentes propuestos nacen con su puesto, así que sus avisos en directo (ADR 0045) les llegan sin configurar nada.
- La calidad de la propuesta depende de la IA de cada uno.
