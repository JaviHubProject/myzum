# ADR 0030: cada dueño solo llega a su página, y no pisa lo que no ha visto

- **Estado:** Aceptada
- **Fecha:** 2026-12-22
- **Hito:** M6a

## Contexto

Es la primera vez que alguien puede escribir en Myzum desde internet. El fallo más grave posible es
que un dueño lea o cambie la página de otro (T1). El más molesto, que dos pestañas abiertas se
borren el trabajo entre ellas.

## Decisión

- Tres rutas, y ninguna admite un id ni un slug para decir **qué** página: `GET` y `PUT
/api/my/page` y `DELETE /api/my/account`. La página sale siempre de `sesión → cuenta → página`
  (ADR 0001). El slug del archivo dice cómo quiere llamarse la propia, no a cuál se accede.
- Escribir pide la sesión, el `Origin` y el token contra CSRF (ADR 0028), y la revisión sobre la que
  se ha editado (`If-Match`). Si alguien ha guardado entre medias, 409 y no se toca nada.
- El nombre de usuario de GitHub lo pone la sesión, diga lo que diga el archivo.
- Un fallo de validación devuelve dónde está y de qué tipo es, nunca lo escrito. Una dirección
  ocupada dice solo que no está disponible; las reservadas son una lista pública.
- **Borrar la cuenta borra de verdad:** el Durable Object, la fila del índice y todas las sesiones.
  No hay papelera. En el Durable Object queda una marca vacía, sin datos de nadie, para que un
  guardado que ya estuviera en camino no lo devuelva a la vida.
- **La dirección buena es la del índice.** Cambiarla es un paso condicionado a la que había: de dos
  cambios a la vez gana uno y el otro recibe un 409.
- **Llevarse los datos** es descargar la misma config que se edita, en JSON. JSON es YAML válido,
  así que el archivo sirve tal cual para el sitio personal (ADR 0027).

## Alternativas consideradas

- **Leer YAML en el navegador:** el plan lo preveía. Añade un analizador entero y su superficie (T32)
  para algo que se hace una vez; el editor importa el JSON que él mismo exporta, y un comando pasa
  los YAML de `local/` a ese formato.
- **Gana el último que guarda:** más simple, y pierde trabajo sin avisar.
- **Guardar cada campo por separado:** más peticiones, y estados a medias que nadie ha elegido.

## Consecuencias

- Al cambiar de dirección, la anterior queda libre y otra persona puede cogerla. Con invitación el
  riesgo es bajo; antes del registro abierto (M7a) habrá que reservarla un tiempo. Hecho: el ADR 0037 la guarda 90 días.
- Un proyecto puede declarar un `repoId` que no es suyo. Hoy no hace nada; M6b tiene que comprobarlo
  contra la instalación de la GitHub App antes de enseñar un solo evento (T14).

## Cómo se comprueba

- `apps/worker/test/owner.test.ts`: dos dueños que intentan verse y pisarse, con ids ajenos en la
  ruta, la consulta, las cabeceras y el cuerpo; revisiones viejas; peticiones desde otra web; y que
  borrar no deja nada.
