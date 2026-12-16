# ADR 0003: Minimizar los datos al recibirlos, no al mostrarlos

- **Estado:** Aceptada
- **Fecha:** 2026-12-16

## Contexto

Los webhooks de GitHub traen mucho más de lo que Myzum necesita: emails de autores,
nombres completos, listas de archivos, URLs internas, datos de otras personas que
colaboran en el repo. Esas personas no han aceptado nada con Myzum y son **terceros** a
efectos del RGPD. Todo lo que guardamos es algo que se puede filtrar, que hay que exportar
y borrar, y que hay que justificar.

## Decisión

- El conector normaliza cada payload a un `MyzumEvent` **extrayendo solo los campos de su
  lista blanca** (ver ADR 0011). Todo lo demás se descarta antes de tocar el
  almacenamiento.
- Nunca se guardan emails, listas de archivos, diffs, contenido de código ni nombres
  reales de terceros. De los autores se guarda como mucho el `login` público de GitHub.
- Los repos privados se identifican por id interno; el nombre que se muestra es el que
  elige el dueño.
- El normalizador calcula en el momento los indicadores derivados que harán falta
  después, como `aiAssisted` a partir de los trailers `Co-authored-by`, para no tener que
  guardar el mensaje entero solo por eso.

## Alternativas consideradas

- **Guardar el payload crudo y filtrar al mostrar**: más flexible para funciones futuras,
  pero convierte el almacenamiento en un archivo de datos personales de terceros.

## Consecuencias

- Ni siquiera el modo completo puede filtrar un email: no existe en ningún sitio.
- La exportación RGPD es más pequeña y fácil de entender.
- Una función futura que necesite un campo nuevo solo tendrá datos a partir de ese
  momento. Lo aceptamos a cambio de la privacidad.
