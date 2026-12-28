# ADR 0046: Real, simulado o en calma, edificio a edificio

- **Estado:** Aceptada. Concreta los ADR 0005 y 0035.
- **Fecha:** 2026-12-28

## Contexto

La ciudad entera iba en un solo modo. El Director quiere enseñar lo real de unos proyectos y tener otros en simulado. Y
con la ciudad en «Animada» no salía ningún selector: solo había una opción.

## Decisión

1. **El dueño elige en cada edificio** qué se ve dentro: real, simulado, en calma o lo que diga la ciudad.
2. **Lo real sigue pidiendo un código.** Sin él, un edificio «real» se ve en calma: no se pone algo inventado en su lugar.
3. **En simulado o en calma, lo real no sale del servidor** para nadie, tampoco para quien tenga código. Es el mismo
   filtro que decide si un proyecto se publica, así que además lo guardado de ese edificio se borra al guardar.
4. **Quien mira también puede cambiarlo.** Dentro de una oficina, solo la suya; en la ciudad, todas. En calma y
   simulado se puede siempre; real, solo donde lo haya.
5. **Lo inventado se dice siempre:** en el aviso de arriba, en el panel de la oficina y junto al estado del edificio.
6. **A su dueño, «Ver mi ciudad» le abre lo real:** se hace un código de un día para él, como el que ya existía en
   Invitados.

## Consecuencias

- La página pública dice en qué modo está cada edificio. No dice si hay códigos ni si ha pasado algo.
- Al volver un edificio a real, empieza sin historial.
