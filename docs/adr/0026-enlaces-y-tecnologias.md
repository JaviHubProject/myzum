# ADR 0026: enlaces externos y tecnologías en la página pública

- **Estado:** Aceptada
- **Fecha:** 2026-12-22
- **Hito:** M4b

## Contexto

Un portfolio sin enlaces al código, a la web de cada proyecto o a los perfiles de su autor no
sirve para lo que se usa. Hasta ahora `h()` solo admitía enlaces internos y el esquema no tenía
ningún campo para una URL, a propósito: una URL que escribe un usuario es la forma más fácil de
colar `javascript:` o de llevar a quien visita a otro sitio sin que lo sepa.

## Decisión

- La página lleva hasta 6 `links` y cada proyecto hasta 4, más `stack` (hasta 8 textos cortos).
  Cada enlace tiene un **tipo de una lista cerrada** (`code`, `site`, `github`, `linkedin`…),
  uno por tipo. El texto que se ve lo pone Myzum según el tipo, nunca el dueño.
- **Un enlace no puede decir una cosa y llevar a otra:** los que llevan el nombre de un servicio
  (`github`, `gitlab`, `linkedin`) solo valen si la dirección es de ese servicio, y en los demás
  se enseña el dominio junto al texto. Lo pidió la revisión de seguridad: sin esto, "GitHub"
  podía llevar a un dominio parecido con el aval de Myzum.
- La URL se valida con una lista blanca de caracteres: solo `https`, dominio con punto, sin
  credenciales, sin espacios ni comillas y 300 caracteres como máximo. Los dominios con
  acentos van en punycode, para que se vea la suplantación.
- En el DOM solo los crea `outside()`, que repite la comprobación y añade
  `rel="noopener noreferrer"` y `target="_blank"`.
- Pasan por la misma lista blanca que el resto: esquema público, proyección y canarios.

## Alternativas consideradas

- **Texto libre en los enlaces:** más flexible, pero permite engañar a quien visita.
- **Deducir el enlace al código del repo conectado:** revelaría repos privados. El dueño lo
  escribe si quiere enseñarlo (ADR 0007 y 0015).
- **Correo de contacto:** se deja fuera; publicarlo atrae spam y un perfil cumple lo mismo.

## Consecuencias

- Al salir a otra web, esa web no recibe la dirección de la página (`noreferrer`).
- Los enlaces se enseñan en los tres modos: los ha escrito el dueño y no son actividad.

## Cómo se comprueba

- `packages/shared/test/links.test.ts`: URLs hostiles rechazadas.
- `apps/web/test/web.test.ts`: `outside()` rechaza lo mismo aunque falle el servidor.
- `apps/worker/test/public-route.test.ts`: solo salen los campos de la lista blanca.
