# ADR 0039: Construir la ciudad desde tus repos públicos

- **Estado:** Aceptada. El punto 2 lo cambia la ADR 0040.
- **Fecha:** 2026-12-27
- **Amenazas:** T61, y las de T14 y T16.

## Contexto

Quien entraba por primera vez se encontraba un edificio de muestra y un formulario. El Director lo probó como
usuario nuevo y esperaba otra cosa: ver sus proyectos de GitHub, elegir cuáles quiere y que se construyan
solos (2026-12-27, en el chat). Hasta ahora Myzum no preguntaba nada a la API de GitHub (ADR 0034).

## Decisión

1. **Se empieza eligiendo.** Una cuenta nueva abre el editor con la isla vacía y la lista de sus repos
   públicos, sin copias de otros. "Añadir proyecto" lleva después a la misma lista.
2. **Solo se lee lo que ese repo ya enseña a cualquiera:** nombre, descripción, lenguajes y web. No hace
   falta ningún permiso ni se guarda ningún token. La petición va identificada con las claves de la App
   porque, sin ellas, GitHub corta a las 60 por hora y por dirección, que en Cloudflare se comparte.
3. **El Worker pregunta por la persona de la sesión, nunca por quien diga el navegador.** Y GitHub tiene que
   confirmar que cada repo es público y de su id: un nombre de usuario puede cambiar de manos.
4. **La obra dura lo que tarda la lectura**, con un mínimo para que se vea. Si GitHub no contesta, el
   edificio queda igual, solo con su nombre. Quien pide menos movimiento lo ve ya terminado.
5. **El directo sigue necesitando la GitHub App** (ADR 0034, 0035). Al acabar se pide ese permiso una vez,
   con los repos ya marcados. Al volver a la pestaña se nota solo.
6. **Nada se publica hasta pulsar Guardar.** Los privados no salen en la lista; se pueden conectar en la
   pestaña GitHub de un edificio, con su permiso aparte (T16).

## Alternativas consideradas

- **Pedir primero la App y listar lo que instale:** obliga a dar permisos antes de ver nada.
- **Leer los repos al entrar, con el token de la persona:** habría que guardarlos o el token.
- **Preguntar a GitHub desde el navegador:** exige abrir la CSP a otro dominio.

## Consecuencias

- Cada repo elegido cuesta dos consultas a GitHub y ninguna escritura. Salen del cupo de la App, que es de
  todos: cada cuenta puede hacer 30 peticiones por minuto. Varias cuentas abusando a la vez podrían
  agotarlo; entonces la lista no sale durante un rato, y lo demás sigue igual.
- Guardar es publicar, así que no se puede mientras haya un edificio a medio leer.
- Si GitHub no reconoce esas claves, se pregunta sin identificarse, con el límite compartido. Si tampoco
  contesta, se ofrece volver a probar o empezar un edificio vacío.
