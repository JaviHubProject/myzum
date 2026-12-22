# ADR 0028: entrar con GitHub, sesión en cookie y solo con invitación

- **Estado:** Aceptada
- **Fecha:** 2026-12-22
- **Hito:** M6a

## Contexto

Editar una ciudad desde la web exige saber de quién es cada petición. Es la primera vez que Myzum
tiene algo que robar: una sesión que controla una página. La regla 6 prohíbe guardar tokens de
GitHub y la 9, datos de quien visita.

## Decisión

**Entrar.** Con la autorización de usuario de la GitHub App: `state` aleatorio y PKCE con S256,
los dos en una cookie de diez minutos y de un solo uso. La vuelta es siempre a la portada: ningún
parámetro decide el destino. El token de GitHub se usa para leer `/user` y se revoca en el acto.
Se guardan el id numérico y el nombre de usuario, nada más.

**Solo con invitación.** `INVITED_GITHUB_IDS` lista **ids numéricos**, porque un nombre de usuario
puede cambiar de manos. Se comprueba al entrar y en cada petición: quitar a alguien borra su
sesión en cuanto la usa. Quien no está invitado no deja ni cuenta ni rastro. Vacía, no entra nadie.

**Sesión.** Un token de 256 bits en una cookie `__Host-`, `HttpOnly`, `Secure` y
`SameSite=Strict`. En D1 solo está su SHA-256. Dura siete días, sin renovarse. Al entrar se
estrena token y se borra el anterior; al salir se borra en el servidor. Diez por cuenta como mucho.
La vuelta de GitHub la empieza otra web y el navegador no envía ahí la cookie `Strict`, así que el
hash de la sesión anterior se guarda en la misma cookie que el `state` (a GitHub no le llega). Si se
va a entrar desde un enlace de otra web, tampoco se conoce esa sesión, y dura hasta que caduca.

**Contra peticiones de otras webs.** Lo que cambia algo exige tres cosas: la cookie `Strict`, un
`Origin` idéntico al nuestro y la cabecera `X-Myzum-CSRF`, que sale del token de sesión y solo
puede leer nuestra web en `/api/me`.

## Alternativas consideradas

- **`SameSite=Lax`:** lo que decía el modelo de amenazas. `Strict` cierra más y aquí no molesta:
  el HTML es el mismo para todos y los datos los pide nuestra propia web.
- **JWT o cookie firmada, sin tabla:** ahorra una lectura, pero no se puede cerrar una sesión.
- **Invitar por nombre de usuario:** más cómodo de escribir y fácil de suplantar.
- **Usuario y contraseña:** guardar contraseñas es justo lo que no queremos.

## Consecuencias

- Cada petición del dueño cuesta una lectura en D1. Las visitas no cambian: no llevan sesión.
- El token contra CSRF se puede calcular a partir del de sesión, pero no al revés.
- Al revocar solo el token, la persona no tiene que volver a autorizar la app cada vez.
- Cambiar los invitados exige desplegar. Vale para unas pocas personas; el registro abierto es
  M7a.
- Alguien sin cuenta puede hacer que preguntemos a GitHub por códigos inventados, si imita la forma
  de un viaje. No escribe nada, pero gasta cuota: riesgo aceptado hasta tener límite de frecuencia.
- Entrar desde un equipo compartido deja la sesión abierta hasta siete días si no se sale.

## Cómo se comprueba

- `apps/worker/test/auth.test.ts`: `state` ajeno, vacío o ausente; respuestas falsas de GitHub;
  sesión robada, caducada o inventada; CSRF con cada pieza por separado; y canarios en lo que se
  guarda.
- `apps/web/e2e`: la portada, con la CSP de producción.
