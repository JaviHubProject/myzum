# ADR 0033: la web se actualiza sola

- **Estado:** aceptada
- **Fecha:** 2026-12-22
- **Amenazas:** cadena de suministro (código que se ejecuta solo en un equipo de casa), T45
  (publicar sin querer) y CSRF contra el botón de publicar.

## Contexto

Hasta ahora, cada mejora de Myzum obligaba a entrar en el equipo y encadenar `git pull`, `pnpm
install` y `pnpm site:deploy`, y cada cambio propio, a volver a hacerlo. El Director pidió que fuera
automático (2026-12-22, en el chat).

## Decisión

Un servicio de systemd en el equipo que ya publica. Se instala una vez y hace tres cosas.

**1. Tiene el editor siempre abierto** (ADR 0032), también solo en `127.0.0.1`.

**2. Trae las mejoras cada cinco minutos y las pone en la web.** Solo si se cumple todo:

- Es un commit de `main`, y se avanza únicamente hacia delante.
- La CI ha pasado **para ese commit exacto**: cada comprobación necesaria, por su nombre, en verde y
  hecha por GitHub Actions. Una que falte o que no se conozca cuenta como "todavía no".
- El commit lleva la firma de GitHub, que es la que pone al fusionar un PR.
- La copia del equipo está en `main` y sin cambios a medias. Si no, no se toca.
- Se instala con `--frozen-lockfile` y con las reglas del ADR 0008.

Si falla, la web sigue con la versión anterior. A la tercera se deja hasta que haya otro commit.

**3. Publica lo tuyo con un botón, y solo así.** El botón enseña todo lo que se va a poder leer,
también el texto del PDF, y avisa de correos y teléfonos. Al aceptar, se guarda una copia de lo que
se ha enseñado. **Todas las publicaciones salen de esa copia**, también las de las mejoras: guardar
no publica, y una actualización nunca saca a internet un cambio a medias. `pnpm site:deploy` sigue
funcionando y también deja esa copia.

El servicio corre con el usuario de siempre, nunca como root, y usa su sesión de `wrangler login`.
Myzum sigue sin ver ninguna credencial.

## Consecuencias

- **Fusionar es desplegar.** El merge pasa a ser el único control antes de que el código llegue a la
  web y se ejecute en ese equipo. Lo protegen el ruleset de `main` y la CI.
- **Riesgo aceptado:** quien consiga fusionar en `main` ejecuta código en ese equipo, con acceso a
  la sesión de Cloudflare y a la red de casa. Antes hacía falta, además, que el dueño actualizase a
  mano, pero lo hacía sin mirar el código. Se reduce del todo cuando la plataforma despliegue desde
  la nube.
- Si el equipo está apagado, la web sigue en pie; solo se retrasan las actualizaciones.
- Para pararlo: `systemctl disable --now myzum`.

## Alternativas consideradas

- **Desplegar desde GitHub Actions:** lo mejor para el código, pero los datos del dueño no están en
  el repo (y no deben estarlo), y habría que guardar allí un token de Cloudflare. Es el camino de la
  plataforma, donde los datos viven en su base de datos.
- **Un webhook que avise de cada merge:** obliga a abrir un puerto de casa a internet.
- **Publicar al guardar:** más corto, pero quita el momento en que se ve qué va a salir.

## Tests que la verifican

- `tools/site/test/auto.test.ts`: CI, firma, ramas, cambios a medias, reintentos y copia aprobada,
  con repositorios de git de verdad; y que el servicio no admite órdenes añadidas.
- `tools/site/test/edit.test.ts`: origen, token y versión al publicar.
- `apps/web/e2e/web.e2e.ts`: sin aceptar, no se publica.
