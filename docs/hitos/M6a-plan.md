# Plan de M6a: tu cuenta y tu ciudad, editables

- **Estado:** propuesta para la gate 1. Se aprueba fusionando este PR.
- **De dónde sale:** el Director quiere que Myzum sea una red social y no un archivo que se
  despliega (2026-12-22): entrar con su cuenta, editar su ciudad desde la web y visitar las de
  otros.

## Qué se podrá ver al terminar

Entras en Myzum con tu GitHub y pulsas **Editar**. Cambias el nombre de un agente por el de uno
que usas de verdad, le das otro color a la torre de Kalorika, eliges el modo en que te ven y
guardas. Quien abre tu enlace lo ve al momento, sin comandos ni archivos.

## Los tres pasos hacia la red social

| Hito                            | Qué podrás hacer                                                                         |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| **M6a · Tu cuenta y tu ciudad** | Entrar con GitHub, editar todo desde la web y elegir el modo                             |
| **M6b · GitHub de verdad**      | Un build, un despliegue o una alerta en Kalorika se ve en su torre en directo            |
| **M7a · Vecinos**               | Explorar otras ciudades y viajar de una a otra, guardar favoritas y denunciar una página |

M6b junta lo que quedaba de M3 (proyecciones por modo), M5 (WebSockets) y M6 (webhooks). Cada
uno tendrá su plan. Los tres modos de visita se podrán **elegir** en M6a, pero hasta M6b
"completo" y "seguro" enseñan la ciudad en calma, porque aún no llegan eventos reales. La web lo
dirá así.

## Entra y no entra

- **Entra:**
  - Entrar y salir con GitHub. Al principio, **solo con invitación**.
  - Editar proyectos, enlaces, salas y modo de visita, con la ciudad delante mientras cambias.
  - **Agentes:** nombre, papel, aspecto (los personajes de Kenney que ya hay) y sala.
  - **Aspecto:** forma, color y remate de cada torre; colores y hora del día de la ciudad.
  - Traer tu `chito.myzum.yaml`, para no reescribir tus seis proyectos, y llevarte una copia.
  - Borrar la cuenta y todos sus datos.
- **No entra:** eventos reales (M6b), explorar otras ciudades (M7a), subir imágenes o modelos
  propios, y leer tus agentes de `.claude/agents/`: Myzum no pide permiso para leer tu código
  (ADR 0007), así que sus nombres se escriben a mano.

## PRs

| PR  | Qué incluye                                                                                                                                                                         | Puesto, modelo y esfuerzo     | Sensible                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ----------------------------------------- |
| 1   | Entrar con GitHub: `state` y PKCE, sesión en cookie `__Host-`, protección CSRF, lista de invitados y cerrar sesión. ADR 0028 (T18 a T21)                                            | `desarrollador`, `opus` alto  | **Sí:** autenticación                     |
| 2   | Tu página: se crea al entrar, se lee y se guarda **sin aceptar nunca un `pageId`** (T1), con copia, importación del YAML y borrado de cuenta. Tests de aislamiento entre dos dueños | `desarrollador`, `opus` alto  | **Sí:** aislamiento y datos               |
| 3   | El editor: proyectos, enlaces, salas, agentes y modo, con vista previa en vivo, teclado, móvil y dos idiomas                                                                        | `desarrollador`, `opus` medio | No                                        |
| 4   | Aspecto de torres, ciudad y agentes: campos nuevos de lista cerrada en la config y la proyección                                                                                    | `desarrollador`, `opus` medio | **Sí:** proyección a visitantes           |
| 5   | Puesta en marcha: `pnpm platform:deploy`, migraciones, manifiesto de la GitHub App y guía paso a paso                                                                               | Jefe                          | **Sí:** despliegue y secretos             |
| 6   | La ciudad en anillos, con el CV en un proyector central. **Añadido por el Director el 2026-12-22, en el chat** (ADR 0031)                                                           | Jefe                          | **Sí:** datos personales en la proyección |

El 1 y el 4 pueden ir en paralelo. El 2 va después del 1, y el 3 después del 2.

**Zonas de control autorizadas:** `package.json` y `apps/worker/package.json` (PR 5, solo
scripts), `pnpm-lock.yaml` (solo enlaces entre paquetes del repo) y, en el cierre,
`THREAT_MODEL.md` y `CLAUDE.md` (solo "Comandos" y "Estado actual"). Ninguna dependencia nueva: la
de leer YAML ya está en el repo.

## Lo que te tocará hacer a ti

Una sola vez, al final y con una guía: crear la GitHub App desde su manifiesto, crear la base de
datos D1 gratuita y guardar tres secretos con `wrangler secret put`. El agente no puede ni debe
hacerlo.

Tu página actual (`myzum-portfolio`) **sigue funcionando** mientras tanto. La plataforma será otro
Worker, `myzum`, y cuando te convenza decides cuál enseñas.

## Topes

- **0 €.** Todo cabe en Workers Free, D1 y Durable Objects SQLite. La cuota diaria
  (100.000 peticiones, unas 50.000 visitas) la comparten **todas** las ciudades de la instancia.
- El editor se descarga aparte: quien visita no lo paga.
- Se guarda en la cuenta lo mínimo: id y nombre de usuario de GitHub. Ni correo ni tokens.

## Decisiones del Director

1. **Solo con invitación al principio.** Propuesta: sí. Abrirlo a cualquiera te hace responsable
   de los datos y del contenido de otras personas, y antes hacen falta el aviso de privacidad, las
   denuncias y poder desactivar páginas. Eso llega con M7a.
2. **El orden: cuenta y editor, después GitHub real, después vecinos.** Propuesta: sí. Los otros
   dos necesitan que haya cuentas, y explorar gana cuando ya hay ciudades vivas. Si prefieres
   vecinos antes que GitHub real, se pueden cambiar.
3. **El sitio personal se mantiene** para quien solo quiera su página. Propuesta: sí.
