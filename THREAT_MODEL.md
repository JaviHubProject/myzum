# Modelo de amenazas de Myzum

- **Versión:** 0.2 (cierre de M4a, M4b y M3a, antes del MVP). Se actualiza en cada hito que toque una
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

| Activo                                               | Por qué importa                               |
| ---------------------------------------------------- | --------------------------------------------- |
| Datos de cada página (config, eventos, historial)    | Aislamiento entre usuarios                    |
| Datos que un modo no permite                         | Promesa central del producto                  |
| Clave privada de la GitHub App y secreto de webhooks | Permiten suplantar a GitHub o leer los repos  |
| Secreto de sesión y de tickets (HMAC)                | Permiten suplantar al dueño o escalar de modo |
| Sesiones del dueño                                   | Control total de su página                    |
| Tokens de enlaces compartidos                        | Dan acceso a modos más permisivos             |
| Identidad de los visitantes                          | Privacidad (RGPD); nunca IP, UA ni ubicación  |
| Datos de terceros en eventos (autores de commits)    | Personas sin relación con Myzum               |
| Cuota del plan gratuito                              | Disponibilidad de todas las páginas           |
| Integridad del código y de los releases              | Cadena de suministro                          |

## 3. Actores

- **Visitante anónimo**: cualquiera con la URL pública.
- **Visitante con enlace**: tiene un token y por tanto otro modo.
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
     └─(3) WSS /ws?ticket ─────────────┐│(5)
                                       ▼▼
                                     PageDO (uno por página, SQLite propio)
                                       ▲
 GitHub ─(6) POST /webhooks ─▶ Worker (HMAC) ─┘
 Worker ─(7) API GitHub (JWT de app → token de instalación de 1 h)
 CI ─(8) GitHub Actions → release firmado (SBOM + procedencia SLSA)
```

## 5. Amenazas y mitigaciones

### 5.1 Multi-tenant (fronteras 2, 4, 5)

| ID  | STRIDE | Amenaza                                                             | Mitigación                                                                                                  | Verificación                                  |
| --- | ------ | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| T1  | I, T   | Un dueño lee o modifica la página de otro cambiando un id en la URL | El `pageId` sale siempre de la sesión; los DOs son independientes (ADR 0001)                                | Tests de aislamiento A↔B por endpoint (M2/M6) |
| T2  | E      | IDOR en enlaces compartidos (revocar o listar los de otro)          | Las operaciones con enlaces filtran por el `page_id` de la sesión                                           | Tests de aislamiento (M5)                     |
| T3  | I      | Adivinar el `pageId` para direccionar un DO                         | 128 bits aleatorios (sin fecha ni orden); los DOs no se exponen directamente: solo el Worker los direcciona | Revisión de rutas (M2)                        |

### 5.2 Modos de privacidad y redacción (frontera 3)

| ID  | STRIDE | Amenaza                                                         | Mitigación                                                                                             | Verificación                             |
| --- | ------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| T4  | I      | Un campo prohibido llega al cliente en modo seguro o simulación | Proyección de lista blanca + esquema `.strict()` por modo, en servidor (ADR 0002)                      | Tests de canarios con fast-check (M3)    |
| T5  | E      | El visitante se cambia de modo manipulando el cliente           | El modo va en un ticket HMAC y en el attachment del socket; el cliente no lo elige                     | Test: ticket alterado → 401 (M5)         |
| T6  | I      | Un campo nuevo de GitHub o de un conector se filtra             | La lista blanca está en el extractor y en la proyección; lo no listado se descarta (ADR 0003, 0011)    | Tests con payloads con campos extra (M6) |
| T7  | I      | La cache pública sirve la respuesta de un modo a otro           | La clave de cache incluye el modo; las respuestas con enlace llevan `Cache-Control: private, no-store` | Test de cabeceras (M5)                   |

### 5.3 Side channels de la simulación y del modo seguro

| ID  | STRIDE | Amenaza                                                                 | Mitigación                                                                                             | Verificación                                                       |
| --- | ------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| T8  | I      | El ritmo de los eventos simulados revela actividad real                 | El simulador corre en el cliente, con semilla aleatoria por carga; el servidor no participa (ADR 0005) | Lint: el worker no importa el simulador; 0 frames en `ingest` (M5) |
| T9  | I      | La respuesta de configuración en simulación varía con la actividad real | Sin `project_state`, recuentos ni marcas de tiempo de actividad; ETag solo depende de la config        | Test: respuesta idéntica con y sin eventos (M3)                    |
| T10 | I      | En modo seguro, la hora de llegada revela la hora exacta del evento     | Marcas redondeadas a la hora + entrega por lotes con jitter de 30–120 s                                | Test de la ventana de entrega (M3)                                 |

### 5.4 Webhooks (frontera 6)

| ID  | STRIDE | Amenaza                                                             | Mitigación                                                                                                   | Verificación                                   |
| --- | ------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| T11 | S      | Webhook falsificado                                                 | HMAC-SHA256 (`X-Hub-Signature-256`) verificado en tiempo constante sobre los bytes crudos                    | Tests de firma válida, inválida y ausente (M6) |
| T12 | S, T   | Replay de una entrega válida antigua                                | Deduplicación por `X-GitHub-Delivery` en el DO + descarte de eventos de más de 72 h                          | Test de replay (M6)                            |
| T13 | D      | Payload enorme o costoso que agota los 10 ms de CPU                 | Límite de 512 KB, tipos no suscritos descartados antes de parsear, extracción antes de zod (ADR 0011)        | Test de CPU con los fixtures más grandes (M6)  |
| T14 | E      | Confusión de instalación: un usuario vincula la instalación de otro | El `installation_id` del callback se comprueba con un JWT de la app: `account.id` = `github_id` de la sesión | Test con id ajeno (M6)                         |

### 5.5 GitHub App: mínimo privilegio (frontera 7)

**Decisión de mínimo privilegio (ADR 0007).** La app **no pide `Contents: read`**, aunque
sin él GitHub no envía los eventos `push` ni `release`. Ese permiso permitiría descargar
el código de todos los repos donde está instalada. Una filtración de la clave privada se
convertiría en una filtración de código de todos los usuarios. La actividad se obtiene de
`workflow_run` y `check_suite`, y las releases de la API pública.

| ID  | STRIDE | Amenaza                              | Mitigación                                                                                                      | Verificación                                |
| --- | ------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| T15 | I, E   | Robo de la clave privada de la app   | Permisos de solo lectura sin `Contents`; clave solo como secret de Cloudflare; rotación documentada             | App Manifest versionado y revisado en PR    |
| T16 | I      | Repos privados expuestos por defecto | Solo repos públicos por defecto; los privados son opt-in, sin nombre real ni archivos                           | Tests de proyección con repos privados (M3) |
| T17 | I      | Robo de tokens OAuth de usuario      | No se guardan: se usan para leer `/user` y se descartan. Los tokens de instalación duran 1 h y viven en memoria | Revisión de código (M6)                     |

### 5.6 OAuth y sesiones (frontera 2)

| ID  | STRIDE | Amenaza                             | Mitigación                                                                                 | Verificación                                                      |
| --- | ------ | ----------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- |
| T18 | S      | CSRF en el login OAuth (login CSRF) | `state` aleatorio ligado a una cookie de corta vida + PKCE                                 | Test de `state` inválido (M6)                                     |
| T19 | T      | CSRF en acciones del dueño          | Cookie `__Host-` SameSite=Lax + token sincronizador en cabecera + comprobación de `Origin` | Tests sin token o con `Origin` ajeno (M6)                         |
| T20 | S      | Robo de sesión por XSS              | Cookie httpOnly y Secure; CSP con Trusted Types; sin sumideros de HTML (ADR 0010)          | ESLint + `test:e2e` en la CI: cualquier violación de la CSP falla |
| T21 | S      | Fuerza bruta o fijación de sesión   | Tokens de 256 bits guardados como hash; rotación al hacer login; caducidad de 7 días       | Tests (M6)                                                        |

### 5.7 Enlaces compartidos

| ID  | STRIDE | Amenaza                                 | Mitigación                                                                                     | Verificación                                       |
| --- | ------ | --------------------------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| T22 | I      | El token se filtra por logs o `Referer` | Token en el fragmento `#k=`, intercambio por POST, `Referrer-Policy: no-referrer` (ADR 0004)   | Test: ninguna URL del servidor lleva el token (M5) |
| T23 | E      | Uso tras revocación o caducidad         | Se comprueba en cada intercambio de ticket; al revocar, el DO cierra los sockets de ese enlace | Tests (M5)                                         |
| T24 | I      | Volcado de D1 con los tokens            | Solo se guarda el SHA-256 de tokens de 256 bits                                                | Revisión del esquema (M5)                          |

### 5.8 Presencia de visitantes

| ID  | STRIDE | Amenaza                                                     | Mitigación                                                                                                | Verificación                           |
| --- | ------ | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| T25 | S      | Un visitante se hace pasar por el dueño o por un verificado | Nombres libres marcados "no verificado"; NFKC + skeleton TR39 contra el dueño y los verificados           | Tests de confusables (Fase 1.5)        |
| T26 | T      | Inyección o Trojan Source en el nombre                      | Sin caracteres de control ni bidi, longitud máxima, filtro de palabras; se muestra solo con `textContent` | Tests de saneado (Fase 1.5)            |
| T27 | I      | Rastreo de visitantes (IP, UA, ubicación)                   | Nunca se guardan ni se emiten. El rate limiting usa un hash de la IP en memoria con sal diaria            | Test: frames sin esos campos (M7)      |
| T28 | D      | Inundación de emotes o de conexiones                        | Token bucket por socket, máximo de sockets por página, 20 personajes visibles + "+N"                      | Tests de rate limiting (M7)            |
| T29 | I      | Visitantes falsos en simulación que aparenten tráfico real  | El simulador no genera visitantes y todo lo inventado lleva su aviso a la vista                           | `packages/simulator/test` y `test:e2e` |
| T50 | S      | Alguien toma por real la actividad inventada                | Aviso siempre a la vista, también en pantallas pequeñas, y junto al registro; al salir no queda nada      | `test:e2e`                             |

### 5.9 Contenido de usuario

| ID  | STRIDE | Amenaza                               | Mitigación                                                                         | Verificación                                  |
| --- | ------ | ------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------- |
| T30 | T      | XSS almacenado en textos de la página | Validación zod con longitudes; renderizado con `textContent`; CSP + Trusted Types  | ESLint + tests de `h()` + `test:e2e` en la CI |
| T31 | T      | XSS mediante un logo SVG              | Solo PNG o WebP de menos de 256 KB, validados por magic bytes; `nosniff`           | Tests de subida (Fase 1.5)                    |
| T32 | T, D   | YAML malicioso (bomba de alias, tags) | Parser `yaml` sin tags personalizados, límite de alias y de tamaño, validación zod | Tests de import (Fase 1.5)                    |
| T33 | R      | Página con contenido abusivo          | Reportar página, desactivación por admin y registro de la acción                   | Tests de moderación (Fase 1.5)                |

### 5.10 Disponibilidad y límites del plan gratuito

| ID  | STRIDE | Amenaza                                                 | Mitigación                                                                                                                                                        | Verificación                       |
| --- | ------ | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| T34 | D      | Una página popular agota las 100.000 peticiones diarias | `/assets/*` sin Worker (el HTML sí pasa por él: dos peticiones por visita, ADR 0025); contadores por DO; degradación a snapshot con caché; recepción desactivable | docs/limites-plan-gratuito.md (M8) |
| T35 | D      | Agotar las escrituras de D1                             | Las visitas nunca escriben en D1                                                                                                                                  | Revisión (M2)                      |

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

## 6. Riesgos residuales aceptados

1. **Modo seguro, ritmo agregado.** Las ventanas con jitter ocultan la hora exacta, pero no
   el hecho de que "hubo actividad hoy". Quien necesite ocultarlo debe usar la simulación.
2. **Simulación con recepción activa.** Los frames de presencia comparten DO con `ingest()`
   y su latencia podría variar en milisegundos mientras se procesa un webhook. Se considera
   inexplotable en la práctica; el dueño puede desactivar la recepción en simulación.
3. **Enlace reenviado.** Un enlace compartido sigue funcionando para quien lo reciba hasta
   que caduca o se revoca. Es inherente a los enlaces sin cuenta.
4. **Sin `Contents`.** Los repos sin GitHub Actions no muestran actividad de commits.
5. **Rate limiting aproximado.** Los límites por IP son por ubicación de Cloudflare, no
   globales. Los límites estrictos se aplican por DO.
6. **`/assets/*` responde en cualquier host** que apunte al Worker. Son los mismos archivos
   públicos del repositorio (ADR 0025).
7. **En el sitio personal, el HTML dice qué páginas existen.** Son todas del mismo dueño y todas
   públicas (ADR 0027).

## 7. Cuándo revisar este documento

- Al añadir un conector, un endpoint, un tipo de mensaje WS o un campo a una proyección.
- Al cambiar los permisos de la GitHub App o la CSP.
- Antes de cada release menor.
