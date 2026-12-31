# Modelo de amenazas de Myzum

- **Versión:** 0.3 (cierre de M6b). Se actualiza en cada hito que toque una
  frontera de confianza.
- **Método:** STRIDE por componente. Las mitigaciones enlazan con su ADR y con el test o
  el control de CI que las verifica. "Planificado" indica el hito en que se implementa.

## 1. Alcance y supuestos

Myzum es una plataforma multi-tenant sobre Cloudflare Workers Free: un Worker, un Durable
Object SQLite por página (`PageDO`), una base D1 como índice global y una GitHub App que
envía webhooks. Los visitantes, anónimos o identificados, ven las páginas en tiempo real
en tres modos: **completo**, **seguro** y **simulación**.

Hay una segunda forma de desplegarlo, el **sitio personal** (ADR 0027): un Worker sin D1, sin
Durable Objects, sin secretos y sin rutas de escritura, que sirve páginas ya proyectadas en el
equipo de su dueño. Sus amenazas propias están en 5.12.

Supuestos:

- Cloudflare y GitHub funcionan como documentan: aislamiento entre DOs, verificación TLS,
  firma de webhooks. Un compromiso de estos proveedores queda fuera de alcance.
- El navegador del visitante no está comprometido.
- La persona que opera la instancia es de confianza: tiene los secretos y el rol de
  administración.

## 2. Activos

| Activo                                            | Por qué importa                                                 |
| ------------------------------------------------- | --------------------------------------------------------------- |
| Datos de cada página (config, eventos, historial) | Aislamiento entre usuarios                                      |
| Datos que un modo no permite                      | Promesa central del producto                                    |
| Secreto de webhooks y de la GitHub App            | Permiten suplantar a GitHub o hacerse pasar por Myzum al entrar |
| Sesiones del dueño                                | Control total de su página                                      |
| Códigos de invitado                               | Enseñan eventos reales                                          |
| Identidad de los visitantes                       | Privacidad (RGPD); nunca IP, UA ni ubicación                    |
| Datos de terceros en eventos (autores de commits) | Personas sin relación con Myzum                                 |
| Cuota del plan gratuito                           | Disponibilidad de todas las páginas                             |
| Sesión de Cloudflare del equipo que despliega     | Permite cambiar la web y la plataforma                          |
| Integridad del código y de los releases           | Cadena de suministro                                            |

## 3. Actores

- **Visitante anónimo**: cualquiera con la URL pública.
- **Visitante con código**: ve eventos reales, en el modo que le ha dado su dueño.
- **Usuario malicioso registrado**: dueño de su propia página que intenta llegar a la de
  otro.
- **Atacante de red o de terceros**: falsifica webhooks, hace replay, roba tokens de
  logs.
- **Dependencia o Action comprometida**: código malicioso en la cadena de suministro.
- **Observador de temporización**: alguien que mide cuándo llegan los mensajes para
  deducir actividad real.

## 4. Fronteras de confianza

```
 Navegador ─(1)─▶ /assets/* (Cloudflare, sin Worker; públicos e iguales para todos)
     │
     ├─(2) HTTPS HTML, /api, /auth ─▶ Worker ─(4)─▶ D1 (índice global)
     │                                  │
     └─(3) WSS /api/p/:slug/live ──────┐│(5)
                                       ▼▼
                                     PageDO (uno por página, SQLite propio)
                                       ▲
 GitHub ─(6) POST /webhooks ─▶ Worker (HMAC) ─┘
 Worker ─(7) GitHub, solo al entrar (OAuth → /user). Sin clave privada ni tokens de instalación
 Equipo del dueño ─(9) editor en 127.0.0.1, servicio que despliega (ADR 0032, 0033, 0038)
 Agentes de IA del dueño ─(10) POST /api/equipo* ─▶ Worker (llave por edificio, ADR 0045, 0052)
 CI ─(8) GitHub Actions → release firmado (SBOM + procedencia SLSA)
```

## 5. Amenazas y mitigaciones

### 5.1 Multi-tenant (fronteras 2, 4, 5)

| ID  | STRIDE | Amenaza                                                             | Mitigación                                                                                                  | Verificación                    |
| --- | ------ | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------- |
| T1  | I, T   | Un dueño lee o modifica la página de otro cambiando un id en la URL | El `pageId` sale siempre de la sesión; los DOs son independientes (ADR 0001)                                | `owner.test.ts`, `live.test.ts` |
| T2  | E      | IDOR en los códigos de invitado (anular o listar los de otro)       | Viven en el `PageDO` de la página de la sesión: el id de un código ajeno no existe ahí (ADR 0035)           | `live.test.ts`                  |
| T3  | I      | Adivinar el `pageId` para direccionar un DO                         | 128 bits aleatorios (sin fecha ni orden); los DOs no se exponen directamente: solo el Worker los direcciona | Revisión de rutas (M2)          |

### 5.2 Modos de privacidad y redacción (frontera 3)

| ID  | STRIDE | Amenaza                                                         | Mitigación                                                                                                                     | Verificación                                                  |
| --- | ------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| T4  | I      | Un campo prohibido llega al cliente en modo seguro o simulación | Proyección de lista blanca + esquema `.strict()` por modo, en servidor (ADR 0002)                                              | Canarios con fast-check en `history.test.ts` y `live.test.ts` |
| T5  | E      | El visitante se cambia de modo manipulando el cliente           | El modo lo tiene guardado el código, en el servidor, y el socket lo lleva en su `attachment`; el cliente no lo dice (ADR 0035) | `live.test.ts`                                                |
| T6  | I      | Un campo nuevo de GitHub o de un conector se filtra             | La lista blanca está en el extractor y en la proyección; lo no listado se descarta (ADR 0003, 0011)                            | `webhook.test.ts`, con campos de más                          |
| T7  | I      | La cache pública sirve la respuesta de un modo a otro           | La página pública es igual para todos; lo real solo sale por `/api/p/:slug/live`, con `no-store`                               | `live.test.ts`                                                |

### 5.3 Side channels de la simulación y del modo seguro

| ID  | STRIDE | Amenaza                                                                 | Mitigación                                                                                             | Verificación                                                                 |
| --- | ------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| T8  | I      | El ritmo de los eventos simulados revela actividad real                 | El simulador corre en el cliente, con semilla aleatoria por carga; el servidor no participa (ADR 0005) | Lint: el worker no importa el simulador. Sin código no se abre ningún socket |
| T9  | I      | La respuesta de configuración en simulación varía con la actividad real | Sin `project_state`, recuentos ni marcas de tiempo de actividad                                        | `webhook.test.ts`: la misma respuesta antes y después de un evento           |
| T10 | I      | En modo seguro, la hora de llegada revela la hora exacta del evento     | Hora redondeada y entrega de todo junto entre 60 y 322 s después, al azar (ADR 0034)                   | `history.test.ts`, `live.test.ts`                                            |

### 5.4 Webhooks (frontera 6)

| ID  | STRIDE | Amenaza                                                      | Mitigación                                                                                                                                            | Verificación                         |
| --- | ------ | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| T11 | S      | Webhook falsificado                                          | HMAC-SHA256 (`X-Hub-Signature-256`) verificado en tiempo constante sobre los bytes crudos                                                             | `webhook.test.ts`                    |
| T12 | S, T   | Replay de una entrega válida antigua                         | La entrega repetida escribe lo mismo sobre la misma fila: la clave sale de lo que GitHub ha firmado. Lo de hace más de 30 días se descarta (ADR 0034) | `history.test.ts`, `webhook.test.ts` |
| T13 | D      | Payload enorme o costoso que agota los 10 ms de CPU          | Límite de 512 KB, tipos no suscritos descartados antes de parsear, extracción antes de zod (ADR 0011)                                                 | `webhook.test.ts`                    |
| T14 | E      | Confusión de instalación: alguien recibe los eventos de otro | El evento busca a su dueño por el id de GitHub del propietario del repo, que viene firmado. Lo que diga una config no cuenta (ADR 0034)               | `webhook.test.ts`, con ids ajenos    |

### 5.5 GitHub App: mínimo privilegio (frontera 7)

**Decisión de mínimo privilegio (ADR 0007).** La app **no pide `Contents: read`**, aunque
sin él GitHub no envía los eventos `push` ni `release`. Ese permiso permitiría descargar
el código de todos los repos donde está instalada. Una filtración de la clave privada se
convertiría en una filtración de código de todos los usuarios. Desde M6b, además, Myzum no usa esa
clave: todo llega por webhooks firmados. La actividad se obtiene de
`workflow_run`, `workflow_job` y `check_suite`, y las releases, del workflow que diga su dueño.

| ID  | STRIDE | Amenaza                              | Mitigación                                                                                                                                      | Verificación                         |
| --- | ------ | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| T15 | I, E   | Robo de la clave privada de la app   | Myzum no la usa y no la guarda: el asistente la descarta al crear la App (ADR 0038). Permisos de solo lectura sin `Contents`                    | `platform.test.ts`                   |
| T16 | I      | Repos privados expuestos por defecto | Solo repos públicos por defecto; los privados son opt-in, sin nombre real ni archivos                                                           | `history.test.ts`, `webhook.test.ts` |
| T17 | I      | Robo de tokens OAuth de usuario      | No se guardan: se usan para leer `/user`, sus repos públicos (ADR 0040) y los conectados (ADR 0042), y se revocan. No hay tokens de instalación | `auth.test.ts`                       |

### 5.6 OAuth y sesiones (frontera 2)

| ID  | STRIDE | Amenaza                             | Mitigación                                                                                 | Verificación                                                      |
| --- | ------ | ----------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| T18 | S      | CSRF en el login OAuth (login CSRF) | `state` aleatorio ligado a una cookie de corta vida + PKCE                                 | `auth.test.ts`                                                    |
| T19 | T      | CSRF en acciones del dueño          | Cookie `__Host-` SameSite=Strict + token en cabecera + comprobación de `Origin` (ADR 0028) | `owner.test.ts`, `neighbours.test.ts`                             |
| T20 | S      | Robo de sesión por XSS              | Cookie httpOnly y Secure; CSP con Trusted Types; sin sumideros de HTML (ADR 0010)          | ESLint + `test:e2e` en la CI: cualquier violación de la CSP falla |
| T21 | S      | Fuerza bruta o fijación de sesión   | Tokens de 256 bits guardados como hash; rotación al hacer login; caducidad de 7 días       | `auth.test.ts`                                                    |

### 5.7 Enlaces compartidos

| ID  | STRIDE | Amenaza                                  | Mitigación                                                                                                                                        | Verificación                     |
| --- | ------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| T22 | I      | El código se filtra por logs o `Referer` | Va en el fragmento `#k=`, y al servidor llega en el cuerpo o en `Sec-WebSocket-Protocol`, nunca en la dirección (ADR 0004, 0035)                  | `live.test.ts`, `journey.e2e.ts` |
| T23 | E      | Uso tras revocación o caducidad          | Se comprueba en cada petición; al anular, el DO corta sus sockets. Al caducar dejan de recibir en el momento y se cierran con la siguiente alarma | `live.test.ts`, `journey.e2e.ts` |
| T24 | I      | Volcado de la base con los códigos       | Solo se guarda el SHA-256 de tokens de 256 bits                                                                                                   | `live.test.ts`                   |

### 5.8 Presencia de visitantes

| ID  | STRIDE | Amenaza                                                     | Mitigación                                                                                                | Verificación                           |
| --- | ------ | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| T25 | S      | Un visitante se hace pasar por el dueño o por un verificado | Nombres libres marcados "no verificado"; NFKC + skeleton TR39 contra el dueño y los verificados           | Tests de confusables (Fase 1.5)        |
| T26 | T      | Inyección o Trojan Source en el nombre                      | Sin caracteres de control ni bidi, longitud máxima, filtro de palabras; se muestra solo con `textContent` | Tests de saneado (Fase 1.5)            |
| T27 | I      | Rastreo de visitantes (IP, UA, ubicación)                   | Nunca se guardan ni se emiten. Los límites usan un resumen de la IP con un secreto y el día (ADR 0037)    | `neighbours.test.ts`                   |
| T28 | D      | Inundación de emotes o de conexiones                        | Límites por red y minuto, y un máximo de sockets por código y por página. Sin emotes hasta M7             | `live.test.ts`, `neighbours.test.ts`   |
| T29 | I      | Visitantes falsos en simulación que aparenten tráfico real  | El simulador no genera visitantes y todo lo inventado lleva su aviso a la vista                           | `packages/simulator/test` y `test:e2e` |
| T50 | S      | Alguien toma por real la actividad inventada                | Aviso siempre a la vista, también en pantallas pequeñas, y junto al registro; al salir no queda nada      | `test:e2e`                             |

### 5.9 Contenido de usuario

| ID  | STRIDE | Amenaza                               | Mitigación                                                                                                                                    | Verificación                                  |
| --- | ------ | ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| T30 | T      | XSS almacenado en textos de la página | Validación zod con longitudes; renderizado con `textContent`; CSP + Trusted Types                                                             | ESLint + tests de `h()` + `test:e2e` en la CI |
| T31 | T      | XSS mediante un logo SVG              | Solo PNG o WebP de menos de 256 KB, validados por magic bytes; `nosniff`                                                                      | Tests de subida (Fase 1.5)                    |
| T32 | T, D   | YAML malicioso (bomba de alias, tags) | Parser `yaml` sin tags personalizados, límite de alias y de tamaño, validación zod                                                            | Tests de import (Fase 1.5)                    |
| T33 | R      | Página con contenido abusivo          | Denuncia por motivos, retirada por quien opera la instancia y registro de quién y cuándo. Borrar la cuenta y volver no la devuelve (ADR 0037) | `neighbours.test.ts`, `journey.e2e.ts`        |

### 5.10 Disponibilidad y límites del plan gratuito

| ID  | STRIDE | Amenaza                                                 | Mitigación                                                                                                                                                                        | Verificación                                             |
| --- | ------ | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| T34 | D      | Una página popular agota las 100.000 peticiones diarias | `/assets/*` sin Worker (el HTML sí pasa por él: dos peticiones por visita, ADR 0025), límites por red y minuto, y consulta espaciada si no hay socket                             | `docs/limites-plan-gratuito.md`                          |
| T35 | D      | Agotar las escrituras de D1 y de los DO                 | Las visitas no escriben, salvo una denuncia, con tope. Cada página tiene un tope diario de avisos, guardados, CV y códigos, y lo que provoca un desconocido, uno menor (ADR 0037) | `neighbours.test.ts`, `owner.test.ts`, `webhook.test.ts` |

### 5.11 Cadena de suministro (frontera 8)

| ID  | STRIDE | Amenaza                                                                                                                          | Mitigación                                                                                                                                                               | Verificación                         |
| --- | ------ | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| T36 | T, E   | Versión maliciosa de una dependencia npm                                                                                         | `minimumReleaseAge` de 7 días, `trustPolicy: no-downgrade`, `allowBuilds`, lockfile congelado (ADR 0008)                                                                 | CI: `pnpm install --frozen-lockfile` |
| T37 | T, E   | GitHub Action comprometida o con tag movido                                                                                      | Actions fijadas por SHA, `permissions` mínimos por job, Dependabot para Actions                                                                                          | Scorecard (Pinned-Dependencies)      |
| T38 | I      | Secreto subido al repo                                                                                                           | gitleaks en cada push y PR; `.dev.vars` y `.env*` ignorados                                                                                                              | CI                                   |
| T39 | T      | Asset manipulado o con licencia incompatible                                                                                     | SHA-256 de los zips en `assets.lock.json`; descargas solo desde hosts permitidos (también tras redirecciones); solo los modelos usados; `ASSETS_LICENSES.md` obligatorio | `assets:fetch`, `assets:check` en CI |
| T40 | T      | Release manipulado                                                                                                               | Build en CI con SBOM CycloneDX y procedencia SLSA (`attest-build-provenance`)                                                                                            | Workflow de release (M8)             |
| T41 | T      | Trojan Source (CVE-2021-42574): controles bidi o caracteres invisibles que hacen que el código revisado no sea el que se ejecuta | `pnpm repo:check` falla con cualquier U+202A–U+202E, U+2066–U+2069, U+200B–U+200F, U+2060 o U+FEFF literal en archivos versionados; solo se admiten escapes              | Tests de `tools/repo-checks`         |

### 5.12 Sitio personal (ADR 0027)

| ID  | STRIDE | Amenaza                                                                            | Mitigación                                                                                                                                           | Verificación                           |
| --- | ------ | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| T45 | I      | Se publica algo privado del archivo de `local/` (proyecto oculto, login, orígenes) | Solo se escribe el resultado de la proyección pública; lo de un repo privado necesita `privateOptIn`; lo que se publica se enseña antes de confirmar | Canarios en `tools/site/test`          |
| T46 | T      | Un título o una descripción inyectan HTML en las etiquetas para compartir          | Se escapan al generar el HTML; la CSP no permite código en línea                                                                                     | `tools/site/test`                      |
| T47 | S      | Otro host que apunta al Worker sirve la página como propia                         | Lista blanca de Host: 421 fuera de `ALLOWED_HOSTS`; el primer despliegue sube cerrado                                                                | `apps/worker/test/site.test.ts`        |
| T48 | E      | La sesión de Cloudflare de quien despliega queda en su equipo                      | Myzum no la pide ni la lee: es la de `wrangler login`; se cierra con `wrangler logout`                                                               | Revisión de `tools/site/src/deploy.ts` |
| T49 | I      | Lo retirado sigue en internet: un despliegue antiguo en otra cuenta o subdominio   | `site:deploy` compara la dirección con la anterior, para y dice qué hay que borrar                                                                   | Revisión manual                        |

### 5.13 Enlaces externos

| ID  | STRIDE | Amenaza                                                                      | Mitigación                                                                                                                | Verificación                   |
| --- | ------ | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| T42 | T, E   | Enlace con `javascript:`, credenciales o caracteres que rompen el HTML       | Lista blanca de caracteres, solo `https`, dominio con punto; se valida en el esquema y otra vez en `outside()` (ADR 0026) | `links.test.ts`, `web.test.ts` |
| T43 | S      | Un enlace dice "GitHub" y lleva a otro sitio (phishing con el aval de Myzum) | El texto lo pone Myzum; los servicios con nombre exigen su dominio y los demás lo enseñan; acentos en punycode            | `links.test.ts`                |
| T44 | I      | La web de destino sabe desde qué página se llega                             | `rel="noopener noreferrer"` y `Referrer-Policy: no-referrer`                                                              | `web.test.ts`                  |

### 5.14 Archivos subidos (ADR 0036)

| ID  | STRIDE | Amenaza                                                       | Mitigación                                                                                                                                                          | Verificación                   |
| --- | ------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| T51 | T, E   | Un PDF malicioso ataca a quien lo descarga o al servidor      | El PDF no se sube: el navegador de su dueño lo pinta, y al servidor llegan imágenes JPEG y palabras, que se validan y se limpian. El que se descarga lo monta Myzum | `cv.test.ts`                   |
| T52 | T      | Un PDF malicioso ataca el editor de su dueño                  | pdf.js sin `eval` ni fuentes de fuera y con la CSP del ADR 0010. Corre en el hilo de la página: riesgo aceptado en el ADR 0036                                      | `test:e2e`                     |
| T53 | I      | El CV lleva datos tapados, metadatos o un teléfono sin querer | Antes de subirlo se enseña el texto que se podrá copiar y se avisa de correos y teléfonos; los metadatos de las imágenes se quitan                                  | `cv.test.ts`, `journey.e2e.ts` |

### 5.15 Direcciones y vecinos (ADR 0037)

| ID  | STRIDE | Amenaza                                                                                                              | Mitigación                                                                                                                                                                                                                                                                                                              | Verificación         |
| --- | ------ | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| T54 | S      | Alguien coge la dirección que otro ha dejado y hereda sus enlaces                                                    | Se guarda 90 días para quien la dejó                                                                                                                                                                                                                                                                                    | `owner.test.ts`      |
| T55 | I      | Una página sale en Explorar sin que su dueño quiera                                                                  | Solo si lo pide; un guardado viejo que llega tarde no lo cambia                                                                                                                                                                                                                                                         | `neighbours.test.ts` |
| T56 | T      | Se modera una página equivocada                                                                                      | La orden lleva una marca de la que se ha visto; si no coincide, 409                                                                                                                                                                                                                                                     | `neighbours.test.ts` |
| T61 | I, D   | Leer los repos públicos sirve para llegar a datos de otra persona, a otra dirección o para gastar la cuota de GitHub | Solo `api.github.com`, con rutas fijas e ids numéricos; GitHub tiene que decir que el repo es público y de quien pregunta; lista blanca de campos; con sesión y límite por minuto. La copia que se lee al entrar es solo de su dueño y caduca en un día; la de los conectados se borra con ellos (ADR 0039, 0040, 0042) | `projects.test.ts`   |

### 5.16 El equipo de quien publica (frontera 9)

| ID  | STRIDE | Amenaza                                                                          | Mitigación                                                                                                              | Verificación                       |
| --- | ------ | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| T57 | T, I   | Una web ajena usa el editor local a través del navegador (CSRF, _DNS rebinding_) | Solo escucha en `127.0.0.1`; `Host` exacto, `Origin` y token por arranque (ADR 0032)                                    | `edit.test.ts`, `platform.test.ts` |
| T58 | T, E   | Código malicioso en `main` se instala solo en ese equipo                         | Solo commits fusionados en GitHub, firmados, con la CI en verde para ese commit y sin reescribir la historia (ADR 0033) | `auto.test.ts`                     |
| T59 | I      | Las claves de la GitHub App se filtran al ponerla en marcha                      | Van de GitHub a Cloudflare sin pasar por disco, argumentos ni errores; la clave privada se descarta (ADR 0038)          | `platform.test.ts`                 |
| T60 | S      | Una web ajena cuela su propia App en la plataforma                               | `state` aleatorio, de un solo uso y de una hora                                                                         | `platform.test.ts`                 |

### 5.17 El equipo de agentes en directo (frontera 10, ADR 0045, 0052)

| ID  | STRIDE | Amenaza                                                                         | Mitigación                                                                                                                                                                                                                                                          | Verificación                                     |
| --- | ------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| T62 | I      | Lo que se le pide al agente, el código, las órdenes o las rutas acaban en Myzum | Se recorta en el equipo de su dueño, campo a campo, y el servidor rechaza cualquier campo o valor fuera de la lista                                                                                                                                                 | Canarios en `equipo.test.ts` y `crew.test.ts`    |
| T63 | S      | Alguien se hace pasar por el equipo de otro                                     | Llave de 256 bits por edificio; solo se guarda su SHA-256; el aviso dice a qué página va; se anula al momento, y con ella lo que contó                                                                                                                              | `crew.test.ts`                                   |
| T64 | I      | Quien no debe ve en qué trabaja el equipo                                       | Solo en el modo completo; ni la página pública ni el modo seguro dicen que exista                                                                                                                                                                                   | `crew.test.ts`, `journey.e2e.ts`                 |
| T65 | D      | Un equipo que avisa sin parar gasta la cuota gratuita                           | Un aviso cada 10 s por encargo, límite por llave y minuto, y 4.000 escrituras al día por página                                                                                                                                                                     | `crew.test.ts`, `equipo.test.ts`                 |
| T66 | E      | El script hace algo de más en el equipo de quien lo ejecuta                     | Sin dependencias, sin minificar y no ejecuta nada de lo que recibe. Sin haber conectado antes no manda nada. No se actualiza solo. Solo escribe en su carpeta y, sin tocar lo ajeno, en los ajustes de la IA elegida. Su código está en `.claude/`, zona de control | `equipo.test.ts`                                 |
| T71 | S      | Alguien usa el código de otro para conectar su propio equipo                    | 256 bits, un solo uso, 15 minutos y un edificio; solo se guarda su SHA-256; al conectarse sale en el editor con su fecha y se anula ahí                                                                                                                             | `crew.test.ts`                                   |
| T72 | T      | Una llave robada, o una IA engañada, cambia la oficina que ve la gente          | La propuesta no publica nada: espera a su dueño, se coloca en el borrador y se puede deshacer. Solo se copian campos conocidos, y se pinta como texto                                                                                                               | `crew.test.ts`, `plan.test.ts`, `journey.e2e.ts` |
| T73 | T, E   | La respuesta de una instancia ajena decide qué archivo se cambia en el equipo   | Solo se acepta una IA de la lista y una dirección con la forma esperada; las rutas están en el script                                                                                                                                                               | `equipo.test.ts`                                 |

### 5.18 Departamentos y recorrido de cada proyecto (ADR 0048, 0049)

| ID  | STRIDE | Amenaza                                                                                         | Mitigación                                                                                                                                                                                                                                                                                                                                                         | Verificación                         |
| --- | ------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| T67 | I      | Proponer las salas acaba guardando la lista de archivos de un repo, o mira uno privado          | Solo en repos públicos y sin identificarse; los nombres de las carpetas principales se comparan y se tiran: quedan hasta ocho, los de carpetas que se llaman como suele llamarse una parte. Si el repo pasa a privado, sus salas vuelven al nombre de su tipo cuando su dueño trae de nuevo los datos en el editor; hasta entonces siguen los que ya eran públicos | `parts.test.ts`, `projects.test.ts`  |
| T68 | I, S   | Un desconocido lanza un build desde una copia y pone lo que quiere en el nombre de un trabajo   | El aviso de un trabajo no dice quién lo lanza: solo se acepta si ya se conoce su ejecución y es propia                                                                                                                                                                                                                                                             | `webhook.test.ts`                    |
| T69 | I      | El nombre de un workflow o de un trabajo cuenta un problema de seguridad que su dueño no enseña | Los workflows que son un análisis de seguridad, por cómo se llaman, piden también ese permiso; los trabajos lo piden todos, para que no se sepa por descarte cuál falta. El modo seguro no conoce ni la etapa ni los trabajos                                                                                                                                      | `history.test.ts`, `webhook.test.ts` |
| T70 | D      | Un workflow con cientos de trabajos gasta la cuota o borra los demás avisos                     | Sitio propio (40 por proyecto) y cupo propio (400 al día por página); los que están en cola no llegan a la base de datos                                                                                                                                                                                                                                           | `history.test.ts`, `webhook.test.ts` |

## 6. Riesgos residuales aceptados

1. **Modo seguro, ritmo agregado.** Las ventanas con jitter ocultan la hora exacta, pero no
   el hecho de que "hubo actividad hoy". Quien necesite ocultarlo debe usar la simulación.
2. **La cuota gratuita es de la cuenta de Cloudflare entera.** El sitio personal y la plataforma comparten las
   100.000 peticiones diarias: quien inunde una tumba las dos hasta las 00:00 UTC. Separarlas pide otra
   cuenta.
3. **Código reenviado.** Un código sigue funcionando para quien lo reciba hasta
   que caduca o se revoca. Es inherente a los enlaces sin cuenta.
4. **Sin `Contents`.** Los repos sin GitHub Actions no muestran actividad de commits.
5. **Rate limiting aproximado.** Los límites por IP son por ubicación de Cloudflare, no
   globales. Los límites estrictos se aplican por DO.
6. **`/assets/*` responde en cualquier host** que apunte al Worker. Son los mismos archivos
   públicos del repositorio (ADR 0025).
7. **Una cuenta que abuse a propósito** (borrarse y volver, o poner y quitar repos sin parar) puede agotar las
   escrituras gratuitas del día. Lo publicado se sigue
   viendo. Por eso el registro no viene abierto (ADR 0037).
8. **Quien consiga fusionar en `main` ejecuta código en el equipo que publica**, con su sesión de
   Cloudflare (ADR 0033, 0038).
9. **En el sitio personal, el HTML dice qué páginas existen.** Son todas del mismo dueño y todas
   públicas (ADR 0027).

10. **Se sabe cuándo trabaja el equipo de agentes,** al minuto, y quien lo sabe es quien tiene un código con detalle. El
    título de cada encargo, si se activa, lo escribe un agente: puede decir de más (ADR 0045).
11. **Un repo con cientos de trabajos por cambio gasta peticiones.** Los topes frenan lo que se guarda, no lo que
    GitHub manda, también desde una copia. GitHub pide aprobar los builds de quien colabora por primera vez (ADR 0049).
12. **Conectar una IA es ejecutar un archivo que sirve ese Myzum.** Si la instancia es de otro o la han tomado, puede
    servir otra cosa. Se puede leer antes, y el instalado solo cambia al conectar otra carpeta (ADR 0052).

## 7. Cuándo revisar este documento

- Al añadir un conector, un endpoint, un tipo de mensaje WS o un campo a una proyección.
- Al cambiar los permisos de la GitHub App o la CSP.
- Antes de cada release menor.
