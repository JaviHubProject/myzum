# M2: Worker, D1 y PageDO

**Estado:** terminado el 2026-12-17. Seis PRs de funcionalidad (#10, #12, #14, #16, #18,
#19) y dos de mantenimiento (#13, #17), todos con los 7 checks obligatorios en verde:
lint, tipos, tests, gitleaks, zizmor, revisión de dependencias y CodeQL. Al cerrar, 228
tests.

## Qué se hizo

| PR  | Contenido                                                                                    |
| --- | -------------------------------------------------------------------------------------------- |
| #10 | Worker con Hono y tests dentro del runtime real (workerd) con `@cloudflare/vitest-plugin`    |
| #12 | Cabeceras de seguridad en todas las respuestas, CSP con Trusted Types y lista blanca de Host |
| #14 | Índice global en D1 (cuentas y páginas), migraciones y ids aleatorios de 128 bits            |
| #16 | `PageDO`: un Durable Object con SQLite por página y una única entrada tipada                 |
| #18 | Ruta pública `GET /api/p/:slug` con proyección por lista blanca                              |
| #19 | Siembra local desde `local/*.myzum.yaml` con un punto de entrada solo de desarrollo          |
| #13 | Dependabot agrupa la cadena de Cloudflare                                                    |
| #17 | Comprobación anti Trojan Source y de la pareja `wrangler`/`workers-types`                    |

## Decisiones clave

- **Aislamiento por construcción** ([ADR 0001](adr/0001-durable-object-por-pagina.md)).
  - **Ids:** `pageId` y `accountId` son 128 bits aleatorios (no ULID) con tipo propio
    (_branded_).
  - **Origen de un `PageId`:** solo puede salir de D1 o del generador. ESLint prohíbe
    validarlo desde texto, fabricarlo con un cast o usar el binding del DO fuera de
    `pageStub()`.
- **Redacción en el servidor por lista blanca**
  ([ADR 0002](adr/0002-redaccion-en-servidor-con-lista-blanca.md),
  [ADR 0015](adr/0015-pagina-publica-lista-blanca-y-cache.md)).
  - **Construcción:** la vista pública se construye campo a campo dentro del DO y se
    valida con un esquema `.strict()`.
  - **Canarios:** comprueban que no salen `pageId`, `accountId`, `ownerLogin`, los
    orígenes ni los proyectos ocultos.
  - **404:** la respuesta es la misma para un slug inexistente, reservado o sin config.
  - **Escrituras:** ninguna por visita (comprobado sobre D1 y sobre el estado del DO).
  - **Caché:** solo `private`.
  - **Modo de visita:** lo decide siempre el servidor, nunca el cliente.
- **Validación de la entrada en el DO.**
  - **Límites:** tope de 256 KB en bytes UTF-8; el Worker corta antes de llegar al DO.
  - **Prototype pollution:** rechazo de `__proto__`, `constructor` y `prototype`.
  - **Versiones:** las futuras se rechazan.
  - **Errores:** solo devuelven ruta y código, sin valores del cliente, como mucho 20 y
    con cada segmento truncado.
  - **Contador:** revisión por escritura.
- **Perímetro HTTP.**
  - **Host** ([ADR 0014](adr/0014-lista-blanca-de-host.md)): lista blanca con 421 antes de
    cualquier ruta.
  - **CSP** ([ADR 0010](adr/0010-csp-y-trusted-types.md)): estricta, con Trusted Types y
    HSTS solo en el dominio propio.
  - **SQL:** solo como literal con parámetros, impuesto por ESLint.
- **Sin código de desarrollo en producción**
  ([ADR 0016](adr/0016-siembra-local-con-punto-de-entrada-de-desarrollo.md)).
  - **Dos puntos de entrada:** la siembra vive en un punto de entrada aparte, no detrás de
    un flag.
  - **Test del bundle:** construye el de producción, comprueba que no contiene nada de
    desarrollo y usa el bundle de desarrollo como control positivo.
  - **Token:** se compara en tiempo constante.
- **Cadena de suministro** ([ADR 0008](adr/0008-cadena-de-suministro-pnpm.md),
  [ADR 0013](adr/0013-codeql-excepcion-por-archivo.md)).
  - **pnpm:** versiones exactas, 7 días de espera mínima y `trustPolicy: no-downgrade`.
  - **Scripts de instalación:** denegados uno a uno.
  - **Excepciones:** de licencia por paquete; las de CodeQL se descartan alerta a alerta,
    sin excluir rutas.
  - **Defensa contra Trojan Source** (CVE-2021-42574): `pnpm repo:check` falla con
    cualquier carácter bidi o de anchura cero literal (T41 en el
    [modelo de amenazas](../THREAT_MODEL.md)).

## Hallazgos de seguridad

### 1. Posible toma de control de un paquete (falso positivo bien resuelto)

- **Qué saltó:** `trustPolicy: no-downgrade` bloqueó `@cloudflare/vitest-pool-workers@0.23.0`.
  Las versiones anteriores se publicaban desde GitHub Actions con procedencia; esta salió
  desde una cuenta personal y sin atestación, el patrón de una cuenta de publicador robada.
- **Cómo se investigó, sin ejecutar el paquete:** metadatos del registro y `diff` de los
  tarballs. El único cambio era un aviso de que el paquete estaba obsoleto.
- **Resolución:** se migró a su sucesor, `@cloudflare/vitest-plugin`, que sí tiene
  procedencia. No se relajó ninguna política.
- Informe completo:
  [docs/security/2026-12-16-trust-downgrade-vitest-pool-workers.md](security/2026-12-16-trust-downgrade-vitest-pool-workers.md).

### 2. El script de siembra seguía redirecciones

- **El fallo:** en la revisión del PR #19 se vio que el `fetch` del script usaba el valor
  por defecto, `redirect: 'follow'`. Un 307 o 308 habría reenviado el cuerpo, con la
  config del dueño, a otro destino. undici solo quita `Authorization` si cambia el
  origen, y otro puerto de localhost ya cuenta como origen distinto aunque reciba el
  cuerpo.
- **La validación de la URL:** tampoco rechazaba credenciales embebidas (`user:pass@`).
- **Corrección:**
  - `redirect: 'error'`;
  - comparación exacta del hostname ya analizado (`localhost`, `127.0.0.1`, `[::1]`);
  - rechazo de credenciales;
  - el token solo en la cabecera.
- **Pruebas:** tests contra servidores HTTP reales con 301, 302, 303, 307 y 308, en los que
  el segundo servidor no recibe nada. Al quitar `redirect: 'error'`, los cinco fallan.

## Lecciones

- **Probar de punta a punta aporta más que los tests unitarios.** Arrancar `wrangler dev`
  de verdad descubrió que workerd rechaza un módulo de entrada que exporte constantes,
  algo que ningún test unitario veía.
- **Comprobar que cada test detecta lo que dice cubrir.** Los tests de "cero escrituras" y
  de redirecciones se verificaron con mutaciones: se mete el fallo a propósito y se
  confirma que el test lo detecta.

## Siguiente

M3: proyecciones por modo, simulador en el cliente y canarios. El ADR 0015 ya fija dos
requisitos para M3:

- el modo lo decide el servidor;
- toda clave de caché compartida debe incluir el modo.
