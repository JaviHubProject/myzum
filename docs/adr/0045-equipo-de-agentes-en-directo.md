# ADR 0045: El equipo de agentes de IA, en directo en la oficina

- **Estado:** Aceptada. Plan: `docs/hitos/M7b-plan.md`.
- **Fecha:** 2026-12-28

## Contexto

El Director quiere ver en cada oficina qué agente de Claude Code trabaja, en qué y si se ha atascado: cada puesto, un
personaje. Los hooks de Claude Code dan todo lo que hace un agente: órdenes, código, rutas y errores.

## Decisión

1. **El recorte se hace en el equipo de quien trabaja.** Un script sin dependencias (`tools/site/src/equipo.ts`) recibe
   el aviso y manda cinco campos: puesto, encargo, clase de tarea, estado y, solo si se pide al conectar, el título
   corto. No se usan hooks HTTP porque envían el aviso entero.
2. **El servidor no se fía:** esquema estricto con listas cerradas, 1 KB como mucho y un campo de más es un rechazo.
3. **La llave nace en ese equipo y no sale de él** salvo para avisar. En Myzum se pega su huella, un SHA-256, que
   no sirve para nada más. Es de un edificio, se anula con un clic y solo sirve para esto. Cambia lo que decía el plan
   (enseñarla una vez): así no pasa por ninguna pantalla ni portapapeles.
4. **Lo ve quien tenga un código con detalle.** El modo seguro y la página pública no dicen ni que exista: el puesto de
   cada personaje se queda en el editor.
5. **Sin historial.** Un solo valor por página con lo último de cada uno, que caduca a los diez minutos.
6. **Con freno en los dos lados:** un aviso cada diez segundos por encargo en el script y 4.000 al día por página en el
   servidor. Pasado el tope se ignoran sin error.
7. **Nunca estorba:** los hooks son asíncronos y, pase lo que pase, el script acaba bien y callado.

## Consecuencias

- Los hooks están en `.claude/settings.json`, así que se ejecutan en el equipo de cualquiera que abra este repo con
  Claude Code. Sin haber conectado antes, el script no manda nada.
- El identificador del encargo se calcula con la llave: con él no se llega al de la sesión.
- «Con un problema» son tres fallos seguidos, o que la sesión se corte por un error: es una estimación.
- Quien tenga la llave puede inventarse lo que hace el equipo de ese edificio, y nada más.
