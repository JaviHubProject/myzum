# ADR 0029: el aspecto se elige de listas cerradas

- **Estado:** Aceptada
- **Fecha:** 2026-12-22
- **Hito:** M6a

## Contexto

Cada persona quiere que su ciudad se distinga y que sus agentes se parezcan a los que usa. Es
contenido que escribe un usuario y que ve cualquiera, y dibujarlo no puede costar más ni abrir una
puerta nueva.

## Decisión

- **Torre:** `tower` con forma (seis, cada una con su azotea), color de fachada y color de remates.
- **Ciudad:** `theme.time`, de noche, al atardecer o de día.
- **Agente:** `look`, uno de los seis personajes de Kenney que ya se descargan. El accesorio sigue
  yendo con el papel, así que quien lleva seguridad se reconoce por el escudo.
- Todo son listas cerradas o colores `#rrggbb`, y todo es opcional: lo que falte lo pone Myzum
  como hasta ahora, y una config de antes no cambia.
- Son campos nuevos en la lista blanca de la página pública, con su canario (ADR 0002).

## Alternativas consideradas

- **Subir modelos o imágenes propias:** abre XSS, contenido abusivo, licencias y peso.
- **Elegir la azotea aparte de la forma:** cada azotea está hecha para la planta de su torre, y
  mezcladas quedan flotando. Se puede cambiar su color.
- **Cielo de cualquier color:** el texto va encima del dibujo y dejaría de leerse. Los tres cielos
  tienen contraste comprobado.

## Consecuencias

- Los colores los elige una persona: una torre puede quedar fea, pero no ilegible.
- Los campos son nuevos dentro de la versión 1 de la config. Si se guardan y después se vuelve a un
  Worker anterior, ese Worker no los conoce y la página da 404 hasta volver a subir de versión.
- Añadir una forma o un personaje es código, no contenido.

## Cómo se comprueba

- `packages/shared/test/looks.test.ts`: valores hostiles rechazados.
- `packages/engine/test`: cada valor de la config tiene su torre y su personaje.
- `apps/worker/test/public-route.test.ts`: solo salen los campos de la lista blanca.
- `apps/web/test/web.test.ts`: contraste del texto sobre los tres cielos.
