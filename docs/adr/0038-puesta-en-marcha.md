# ADR 0038: Poner en marcha la plataforma con dos botones

- **Estado:** Aceptada
- **Fecha:** 2026-12-27
- **Amenazas:** robo de las claves de la GitHub App, CSRF contra el editor local, T45 (publicar sin
  querer) y desplegar en la cuenta equivocada.

## Contexto

La plataforma necesita una base de datos D1, un Worker, una GitHub App y tres claves. Hacerlo a mano son
una docena de comandos y copiar secretos de una pantalla a otra, que es como acaban en un chat o en un
historial. Y ningún agente debe crear esos recursos ni ver esas claves (`CLAUDE.md`).

## Decisión

Una página más en el editor local (ADR 0032, 0033), `/plataforma`, con dos pasos que pulsa su dueño.

1. **Cloudflare.** Dice antes qué va a crear. Crea la base de datos (o usa la que haya), aplica las
   migraciones y sube el Worker `myzum` **sin claves**: funciona, pero nadie puede entrar. Usa la sesión de
   Wrangler que ya tiene el servicio; Myzum no la ve. Antes de crear nada comprueba que en
   esa cuenta está el sitio personal: con la sesión de otra, se para.
2. **GitHub.** Un formulario lleva a GitHub la App ya rellena (_manifest_), con los permisos del ADR 0007.
   GitHub vuelve con un código de un solo uso, que se cambia por los datos de la App.

**Las claves no tocan el disco.** Van de la respuesta de GitHub a la entrada de `wrangler secret bulk`:
ni archivos, ni argumentos, ni mensajes de error. Si Cloudflare falla, siguen en memoria para
reintentarlo, y durante una hora el servicio no se reinicia para actualizarse. Si aun así se pierden (un
corte de luz), la página lo dice y deja crear otra App. **La clave privada de la App
se descarta**: Myzum no la usa.

**La página no lleva JavaScript.** Solo formularios, con una CSP propia: nada de scripts y `form-action`
limitado a sí misma y a GitHub. Para cambiar algo pide origen y token, como el editor; la vuelta de
GitHub la autoriza un `state` aleatorio, de un solo uso y de una hora, del que en disco solo queda el
resumen. Su `Referrer-Policy` es
`strict-origin`, porque con `no-referrer` el navegador manda `Origin: null` y se rechazaría.

**Después se mantiene sola.** Con cada versión que el servicio compila (ADR 0033), migra y sube también la
plataforma. Si falla, sigue la de antes y se reintenta cada hora. Las migraciones solo añaden, así que la
versión anterior siempre entiende la base de datos.

**Lo que se decide se apunta antes de subirlo.** Quitar a alguien y que la subida falle no lo devuelve en el
siguiente intento.

**Quién entra** se cambia ahí mismo: por nombre de usuario, que se guarda como número, o abierto a
cualquiera con el tope del ADR 0037. Quien la crea entra, modera y consta como responsable.

## Consecuencias

- El riesgo aceptado en el ADR 0033 crece: quien ejecute código en ese equipo puede cambiar también la
  plataforma. Las claves ya guardadas en Cloudflare no se pueden volver a leer desde allí.
- Cualquier programa de ese equipo puede abrir `/plataforma`, igual que el editor (ADR 0032).
- Si las claves se pierden a medias, la App vieja hay que borrarla a mano en GitHub.
- Quien no use el servicio puede seguir los mismos pasos a mano con Wrangler.

## Alternativas consideradas

- **Un script con preguntas:** obliga a pegar las claves en una terminal.
- **Desplegar desde GitHub Actions:** exige un token de Cloudflare guardado en GitHub.
- **Guardar las claves en `.dev.vars` y subirlas desde ahí:** quedan en el disco para siempre.

## Tests que la verifican

- `tools/site/test/platform.test.ts`: orden de los pasos, claves que no quedan en disco ni en argumentos,
  `state` de un solo uso, origen y token, CSP, y qué pasa cuando falla cada parte.
