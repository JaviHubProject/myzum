# ADR 0040: La lista de repos se lee al entrar

- **Estado:** Aceptada. Cambia el punto 2 de la ADR 0039.
- **Fecha:** 2026-12-28
- **Amenazas:** T16, T17, T61.

## Contexto

La ADR 0039 preguntaba a GitHub por los repos públicos con las claves de la App y, si no las aceptaba, sin
identificarse. El 28 de diciembre GitHub dejó de dar la lista en producción. La documentación de GitHub solo
promete ese uso de las claves para las OAuth Apps, y sin identificarse el límite es de 60 por hora y por
dirección, que en Cloudflare se comparte con desconocidos. No se puede depender de ninguno de los dos.

Además, quien recargaba el editor sin haber guardado perdía la ciudad recién construida, y tenía que
guardarla antes de poder elegir su CV.

## Decisión

1. **Se lee al entrar, con el token de quien entra**, que tiene su propio cupo. Es el que ya se usaba para
   saber quién es, y se revoca igual que antes: sigue sin guardarse (T17). Solo se hace con quien puede
   entrar, y tres segundos como mucho por consulta: si falla, se entra igual.
2. **Se guarda una copia de lo que esos repos ya enseñan a cualquiera**, con la misma lista blanca de campos.
   Solo la ve su dueño. Pasado un día no se usa y se borra, igual que con la cuenta o si un aviso de GitHub
   dice que uno de esos repos ya no es público.
3. **Si GitHub contesta, manda él.** La copia solo cuenta en los diez minutos siguientes a entrar, para la
   lista, o cuando GitHub calla. Si dice que un repo ya no es público, la copia no lo resucita (T16).
4. **Si no hay copia ni respuesta, se ofrece volver a entrar.** `/auth/login?volver=editar` devuelve al
   editor: es un sí o no guardado en la cookie del viaje, nunca una dirección.
5. **Lo que se edita queda en el navegador** hasta que se guarda, una semana como mucho. Se borra al guardar,
   al salir y al borrar la cuenta, y no se aplica si hay una versión guardada más nueva.
6. **El CV se puede elegir antes de guardar.** Se convierte y se revisa igual (ADR 0036), y sube justo después
   del primer guardado.

## Alternativas consideradas

- **Tokens de instalación:** habría que guardar la clave privada de la App, que hoy ni se conserva (ADR 0038),
  y no sirven a quien aún no ha instalado nada.
- **Guardar el token de la persona:** lo prohíbe la regla 6.
- **Preguntar desde el navegador:** exige abrir la CSP a otro dominio.

## Consecuencias

- Entrar tarda una consulta más. De cada edificio, con GitHub callado, sale solo su lenguaje principal.
- Un repo recién creado puede tardar diez minutos en salir en la lista, o hasta volver a entrar.
- En el registro queda el número con el que GitHub rechaza una consulta, sin decir de quién era.
