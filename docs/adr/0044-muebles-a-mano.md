# ADR 0044: Los muebles de cada sala se colocan a mano

- **Estado:** Aceptada. Amplía las ADR 0029 y 0041.
- **Fecha:** 2026-12-28

## Contexto

Cada tipo de sala venía amueblado y no se podía tocar. El Director pidió añadir, mover y quitar cada elemento, y más
variedad (2026-12-28, en el chat).

## Decisión

1. **Un catálogo cerrado de 36 muebles** para trabajar, descansar y decorar. Los nuevos se hacen por código; el resto
   son modelos que ya se descargaban.
2. **La sala guarda qué mueble, en qué celda y cuántos cuartos de vuelta.** Es opcional: sin tocar, los de su tipo.
   Hasta 24 por sala. Son números y una lista cerrada, con su sitio en la proyección pública.
3. **No se puede cerrar el paso.** Un mueble que tape una puerta, deje una silla sin salida o pise a otro no se pone, y
   se dice por qué. Se comprueba igual al dibujar: si cambia la planta y uno deja de caber, no se dibuja y no se pierde.
4. **Un rincón encerrado se da por ocupado,** y nadie intenta pasear por él.
5. **Se coloca en un plano hecho de botones,** al lado del 3D, y no arrastrando en la escena: vale en el móvil, con
   teclado y con lector de pantalla.

## Consecuencias

- Al cambiar el tipo de una sala, sus muebles vuelven a ser los de serie.
- Las mesas dan los puestos: en una sala con menos mesas que gente, los demás se sientan en sillas sueltas.
