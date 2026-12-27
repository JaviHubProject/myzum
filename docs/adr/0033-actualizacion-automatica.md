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

Un servicio de systemd en el equipo que ya publica. Se prepara una vez con
`node tools/site/src/auto.ts --install` y hace tres cosas, todas desde **su propia copia del código**
(`~/.local/state/myzum/codigo`), que nadie más toca. Lo que se haga en la copia de trabajo ni le
afecta ni sale a internet.

**1. Tiene el editor siempre abierto** (ADR 0032), también solo en `127.0.0.1`. Si no puede abrirse,
las actualizaciones siguen: quizá traigan el arreglo.

**2. Trae las mejoras cada cinco minutos y las pone en la web.** Solo si se cumple todo:

- Es `refs/heads/main`, por su nombre completo (una etiqueta llamada `main` no cuela otra cosa), y la
  API de GitHub dice que `main` es ese mismo commit.
- Se ha fusionado en GitHub (`web-flow`) y lleva su firma.
- `ci.yml` y `codeql.yml` han terminado bien **para ese commit y por el push a `main`**. Lo que haya
  pasado en un PR no cuenta: su autor puede haber cambiado los workflows.
- Contiene la versión anterior: si alguien reescribe `main`, se para.
- Se instala con `--frozen-lockfile` y con las reglas del ADR 0008.

Si falla, la web sigue con la versión anterior y se vuelve a intentar esperando cada vez más, hasta
seis horas. Una versión nueva no espera por los fallos de la anterior.

**3. Publica lo tuyo con un botón, y solo así.** Enseña todo lo que se va a poder leer, también el
texto del PDF; dice si hay PDF y si no se le puede leer, y avisa de correos y teléfonos. **Salen los
bytes que se han enseñado**, aunque los archivos cambien antes de aceptar. Cuando han salido bien se
apuntan como publicados, y de ahí parten las mejoras: guardar no publica, y una actualización nunca
saca un cambio a medias. `pnpm site:deploy` sigue funcionando y apunta lo mismo.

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
- **Compilar pesa.** El servicio cede el paso al resto del equipo (`nice`), compila como mucho una vez
  por hora y se salta los cambios que no tocan la web (documentación, tests). Una mejora puede tardar
  hasta una hora en verse. Añadido el 2026-12-27 por precaución: el equipo del Director dejó de ser accesible
  poco después de una actualización, sin pruebas de que fuese por esto.
- Para pararlo: `systemctl disable --now myzum`. Si su copia se rompe (un corte de luz a mitad de una
  instalación), se repite `--install` y se reinicia; la web no lo nota.

## Alternativas consideradas

- **Desplegar desde GitHub Actions:** lo mejor para el código, pero los datos del dueño no están en
  el repo (y no deben estarlo), y habría que guardar allí un token de Cloudflare. Es el camino de la
  plataforma, donde los datos viven en su base de datos.
- **Un webhook que avise de cada merge:** obliga a abrir un puerto de casa a internet.
- **Publicar al guardar:** más corto, pero quita el momento en que se ve qué va a salir.

## Tests que la verifican

- `tools/site/test/auto.test.ts`: CI, firma, etiqueta trampa, historia reescrita, reintentos y
  procesos colgados, con repositorios de git de verdad; y que el servicio no admite órdenes añadidas.
- `tools/site/test/edit.test.ts`: origen, token y que se publica lo enseñado.
- `apps/web/e2e/web.e2e.ts`: sin aceptar, no se publica.
