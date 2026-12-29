# ADR 0049: Los trabajos dentro de cada workflow

- **Estado:** Aceptada. Amplía los ADR 0007, 0011 y 0048.
- **Fecha:** 2026-12-29

## Contexto

Un workflow suele hacer varias cosas a la vez: en el de Myzum, `gitleaks`, los tests y la prueba en un navegador van en
el mismo. Con un aviso por workflow, todo eso pasaba en una sola sala. El Director pidió ver el flujo real y autorizó
suscribir la GitHub App al aviso `workflow_job`.

## Decisión

1. **La App se suscribe a `workflow_job`.** No hace falta ningún permiso nuevo: va con `Actions: read`.
2. **De cada trabajo se copia su nombre, cómo va y de qué ejecución es.** Ni sus pasos, ni la máquina, ni las etiquetas.
   Lo que está en cola no se guarda.
3. **Solo se acepta si su ejecución ya se conoce.** El aviso de un trabajo no dice si lo ha lanzado un desconocido desde
   una copia del repo, y el nombre de un trabajo lo puede escribir él. El de la ejecución sí lo dice, y de las ajenas no
   se guarda el nombre del workflow. Sin ese nombre, el trabajo se tira.
4. **Pide dos permisos que ya había:** ramas y workflows, y seguridad. Con el primero solo, se verían todos los trabajos
   menos los de seguridad, y al fallar el workflow se sabría por descarte que es uno de esos.
5. **El modo seguro no sabe que existen,** ni por el contenido ni por cuándo llegan.
6. **Cada trabajo va a su sala,** y debajo de su workflow en la lista. Cómo está el proyecto lo sigue diciendo el workflow
   entero: que un trabajo falle puede estar previsto.
7. **Sitio y cupo propios:** 40 trabajos guardados por proyecto y 400 al día por página. Al entrar se ven los 24 últimos. Un workflow con cien trabajos no
   se lleva por delante los demás avisos.

## Consecuencias

- Quien tuviera ya su GitHub App tiene que marcar «Workflow job» en ella una vez. Mientras tanto todo funciona como antes.
- Si el aviso de un trabajo llega antes que el de su ejecución, ese se pierde. El siguiente ya entra.
- **Riesgo aceptado:** el cupo frena lo que se guarda, no lo que llega. Un repo con cientos de trabajos por cambio, propios
  o de una copia, gasta una petición del plan gratuito por aviso. Los que están en cola no pasan de la firma.
- La etapa de un trabajo es una suposición por su nombre, como la de un workflow.
