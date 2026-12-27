# Plan de M6b, M7a y puesta en marcha: la plataforma entera

- **Estado:** aprobado. El Director delegó las dos gates en el Jefe el 2026-12-27, en el chat, para
  terminar la app: "te doy los permisos necesarios para hacer que esta app se termine y funcione,
  haciendo tú todos los comandos necesarios y commits de PRs". La delegación acaba con este plan.
- **De dónde sale:** cada persona prepara su ciudad y pasa la web a quien quiera. **Para ver eventos
  reales en directo hace falta un código que da el dueño** (idea del Director, 2026-12-27).

## Qué se podrá ver al terminar

Una persona nueva entra con su GitHub, monta su ciudad con clics, conecta un repo y comparte su
dirección. Quien la abre ve la ciudad con actividad inventada, y la web lo dice. Con el código, ve
el build de verdad en cuanto GitHub lo cuenta. Si el dueño anula el código, se corta en el momento.

## Entra y no entra

- **Entra:** webhooks de una GitHub App sin acceso al código, historial por página, directo con
  códigos de invitado, CV en PDF para cualquier cuenta, explorar ciudades de quien quiera salir,
  favoritas, denuncias, aviso de privacidad, límites de frecuencia, asistente de puesta en marcha y
  una prueba completa como usuario nuevo.
- **No entra:** repos de organizaciones (solo los de la cuenta con la que se entra), presencia y
  emotes de visitantes (M7), chat, y otros conectores además de GitHub.

## Decisiones

1. **Sin código no sale ni un dato real**, sea cual sea el modo de la página. El modo público solo
   decide si la ciudad se ve animada (simulación) o en calma.
2. **La App no usa su clave privada.** Todo llega por webhooks firmados. Ni tokens de instalación ni
   llamadas a la API: un proyecto está en calma hasta su primer evento. (ADR 0034)
3. **El evento busca a su dueño por el id de GitHub del propietario del repo**, que viene firmado.
   Escribir en la config el id de un repo ajeno no sirve para recibir nada. (ADR 0034)
4. **El código es un token de 256 bits** en el fragmento, guardado como SHA-256, con caducidad
   obligatoria. Se cambia el ticket HMAC del ADR 0006 por el propio código en
   `Sec-WebSocket-Protocol`: un secreto menos que guardar. (ADR 0035)
5. **Registro solo con invitación** por defecto. El operador puede abrirlo con una variable y un tope
   de cuentas.

## PRs

| PR  | Qué incluye                                                                                                 | Sensible                                    |
| --- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| 1   | Este plan                                                                                                   | No                                          |
| 2   | Eventos reales en el servidor: webhooks con HMAC, extractores, historial en `PageDO` y proyección. ADR 0034 | **Sí:** entradas externas y proyección      |
| 3   | Códigos de invitado y directo por WebSocket en el servidor. ADR 0035                                        | **Sí:** acceso a datos reales               |
| 4   | El directo en la web y, en el editor, conectar repos e invitar                                              | No                                          |
| 5   | CV en PDF para cualquier cuenta                                                                             | **Sí:** archivos subidos y datos personales |
| 6   | Vecinos: explorar, favoritas, denuncias, desactivar páginas, privacidad, límites y registro                 | **Sí:** contenido de terceros               |
| 7   | Asistente de puesta en marcha: GitHub App, D1, migraciones y despliegue                                     | **Sí:** secretos y despliegue               |
| 8   | Prueba completa como usuario nuevo, y lo que salga de ella                                                  | No                                          |
| 9   | Cierre: auditoría de todo lo fusionado, modelo de amenazas, resumen y documentación                         | Revisión de cierre                          |

Los construye el Jefe. En los sensibles, `revisor-seguridad` con contexto limpio, dos rondas como
máximo.

**Zonas de control autorizadas:** `package.json` y los `package.json` de cada paquete (PR 2: `fast-check`, que ya
usan otros paquetes, en los tests de `apps/worker`; PR 5: la
dependencia `pdfjs-dist`, el lector de PDF de Firefox, solo en el editor; PR 7:
scripts), `pnpm-lock.yaml` (lo que se derive), `pnpm-workspace.yaml` (PR 5: no instalar `@napi-rs/canvas`, el binario opcional que pide `pdfjs-dist` y que aquí no se usa), `eslint.config.js` (ignorar `**/.wrangler/**` y ver
`import()` en la regla del simulador, ya apuntado en la deuda) y, en el cierre, `THREAT_MODEL.md` y
`CLAUDE.md` ("Comandos", "Estado actual" y la regla 5, para citar el ADR 0035).

## Terminado cuando

- Un test de extremo a extremo en Chrome, con un GitHub simulado, recorre: entrar, crear la ciudad,
  editar, conectar un repo, compartir, mirar sin código (0 eventos reales), mirar con código (el
  evento aparece) y anular el código (se corta).
- T1, T2, T4, T9, T10, T16 y T29 tienen su test, validado metiendo el fallo a propósito.
- Todo cabe en los planes gratuitos.

## Lo que queda para el Director

Una vez: crear la GitHub App (dos clics, con el manifiesto ya relleno) y confirmar en Cloudflare. El
agente no puede ni debe hacerlo. **La página actual sigue en su dirección**, funcione o no la
plataforma: es la que va en las candidaturas.
