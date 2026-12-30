# ADR 0050: Añadir un proyecto privado desde la lista

- **Estado:** Aceptada. Amplía los ADR 0039 y 0042.
- **Fecha:** 2026-12-31
- **Amenazas:** T16.

## Contexto

«Añadir proyecto» solo enseñaba los repos públicos. Para uno privado había que empezar un edificio vacío y buscarlo
luego en su pestaña de GitHub. El Director pidió poder añadirlo directamente, aunque no salga entre los propuestos.

## Decisión

1. **Debajo de los públicos salen los conectados que no están en esa lista,** con los privados marcados. Solo los ve su
   dueño: es la misma lista que ya se cargaba en la pestaña de GitHub, sin preguntar nada nuevo.
2. **Si tampoco sale ahí, un enlace lleva a GitHub** a marcarlo. Al volver, aparece.
3. **El edificio nace sin el nombre del repo y sin verse.** Se rellena con lo que ya se sabía, su dueño le pone el nombre
   y permite enseñarlo en la misma pantalla. Las reglas de la T16 no cambian.

## Consecuencias

- Un edificio de un repo privado sin descripción se tomaba por uno a medio leer y se quitaba al recargar. Ya no.
- Los repos de una organización siguen sin poder añadirse: Myzum solo admite los de la cuenta de quien entra.
