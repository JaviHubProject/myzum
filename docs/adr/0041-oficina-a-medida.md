# ADR 0041: La oficina se monta con las salas de cada proyecto

- **Estado:** Aceptada
- **Fecha:** 2026-12-28

## Contexto

La planta era fija: seis salas de trabajo, cocina y recepción. Quitar la cocina la quitaba de la lista y no del
dibujo, y a partir de la séptima sala de trabajo no se dibujaba ninguna más. El Director pidió elegir cuántas
salas hay y de qué tipo, un comedor y una recepción como los de una empresa, y que quien no trabaja se mueva
con libertad (2026-12-28, en el chat).

## Decisión

1. **La planta se compone con las salas que haya, hasta doce.** El preset hace de muestrario: de él salen los
   muebles y el color de cada tipo. Van en filas, lo más cuadradas posible, y la última de cada fila se ensancha
   para no dejar huecos. Entre salas vecinas siempre hay puerta. Sin tocar nada, sale la planta de antes.
2. **Una planta grande se encoge hasta caber en la azotea.**
3. **En el comedor y la recepción no trabaja nadie.** Quien estuviera apuntado a una pasa a una sala de trabajo.
4. **Sentado en su mesa quiere decir trabajando.** Sin nada que hacer, cada uno descansa en el comedor, toma café
   o pasea por donde quiera. Con un evento va a su mesa, y al acabar vuelve a estar libre.
5. **Quien mira la oficina sale en ella**, en la recepción. Solo se ve a sí mismo: no se envía nada a nadie.
6. **Los muebles nuevos se hacen por código**, sin modelos de terceros ni licencias que añadir.

## Alternativas consideradas

- **Más huecos fijos:** seguiría habiendo salas vacías o salas que no se dibujan.
- **Ver también a los demás visitantes:** hace falta avisar al servidor de cada llegada (T28, regla 9). Va con el
  directo del equipo, en su propio plan.

## Consecuencias

- El tope de peso de la web se separa en dos: lo que descarga quien visita y el editor, que solo paga quien edita.
