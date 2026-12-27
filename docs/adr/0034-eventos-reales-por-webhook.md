# ADR 0034: Eventos reales de GitHub solo por webhook, sin clave privada

- **Estado:** Aceptada
- **Fecha:** 2026-12-27
- **Concreta:** ADR 0003 (minimizar), 0007 (App sin `Contents`) y 0011 (extracción y CPU)

## Contexto

La GitHub App puede dar datos de dos formas: por webhooks, o pidiendo tokens de instalación con su
clave privada para consultar la API. La clave privada permite hacerse pasar por la App en **todos**
los repos de **todas** las personas que la instalen. Es el secreto más peligroso que Myzum podría
tener.

Además hay que decidir a qué página va cada aviso. La config la escribe su dueño, así que el `repoId`
que haya en ella no prueba nada.

## Decisión

1. **La clave privada no se usa ni se guarda.** Todo llega por webhook, firmado con HMAC. Un proyecto
   está en calma hasta su primer evento.
2. **La página la decide `repository.owner.id`**, que viene firmado por GitHub: persona → cuenta →
   página. Dentro de ella, el evento va a los proyectos cuya config siga ese repo. Escribir el id de
   un repo ajeno no sirve de nada (T1).
3. **Solo repos de personas**, no de organizaciones: ahí el dueño firmado no es una persona, y saber
   quién puede enseñarlos exigiría la API.
4. **Si un repo es privado lo dice GitHub** en cada aviso, no la config. Sin permiso expreso no se
   guarda nada (T16).
5. **Se guarda solo lo que el dueño ha activado.** Al desactivarlo se borra también de lo guardado.
   Una alerta de seguridad ni siquiera se cuenta sin su permiso.
6. **De un PR hecho desde una copia ajena** solo se guarda si ha ido bien o mal: la rama, el mensaje y
   el nombre del workflow los escribe un desconocido.
7. **La clave que evita repetidos sale del contenido firmado**, no de `X-GitHub-Delivery`, que es una
   cabecera sin firmar.
8. **El historial es una fila por proyecto**, con 30 eventos y 30 días como máximo. Guardar uno
   escribe una fila, y enseñar la página lee una por proyecto.
9. En D1 se apuntan los repos (id, nombre y si es privado) para que su dueño elija de una lista. Solo
   se los enseña a él, y se borran con la App o con la cuenta.

La respuesta a GitHub es siempre `202`, use o no Myzum esa persona.

## Alternativas consideradas

- **Pedir el estado inicial a la API:** la oficina tendría datos desde el primer momento, a cambio de
  guardar la clave privada. No compensa.
- **Fiarse del `repoId` de la config:** cualquiera podría enseñar los builds de otro.
- **Una fila por evento:** más cómodo de consultar, pero cada visita leería cientos de filas de la
  cuota diaria.

## Consecuencias

- Quien instala la App antes de crear su cuenta no ve sus repos en la lista hasta que pasa algo en
  ellos, o hasta que cambia los repos de la instalación.
- Un robo del secreto de webhooks permite inventar eventos, no leer nada de nadie.
