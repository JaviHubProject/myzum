# ADR 0016: Siembra local con un punto de entrada solo de desarrollo

- **Estado:** Aceptada
- **Fecha:** 2026-12-17

## Contexto

Hasta que exista el editor (M6) y el login (M3), la única forma de ver una página real en
local es cargar la config del dueño, que vive en `local/*.myzum.yaml` (ignorado por git).
Hace falta una ruta que escriba en D1 y en el PageDO sin sesión. Esa ruta **no puede
existir en producción**, ni siquiera desactivada con una variable: un flag mal puesto
abriría una escritura sin autenticar.

## Decisión

- **Dos puntos de entrada.** `src/index.ts` (producción, `main` de `wrangler.jsonc`) no
  sabe nada del desarrollo. `src/dev-entry.ts` envuelve la misma app y añade
  `POST /__dev/seed/:slug`. Solo lo usa `pnpm dev:worker` (`wrangler dev src/dev-entry.ts`): el
  argumento sustituye a `main` en local, sin duplicar la config de Wrangler.
- **ESLint:** ningún archivo del worker puede importar `dev-entry.ts` ni `src/dev/`,
  salvo el propio punto de entrada de desarrollo y los tests.
- **Test del bundle** (`tools/dev-seed/test/bundle.test.ts`):
  - construye el bundle de producción con `wrangler deploy --dry-run`, sin subir nada;
  - comprueba que no contiene la ruta, el nombre del token, el valor de `.dev.vars` ni
    ninguna marca de `src/dev/`;
  - como control, construye también el de desarrollo y comprueba que esas marcas sí
    están, para que el test no pase por estar mal hecho.
- **Token:** `DEV_SEED_TOKEN` sale de `apps/worker/.dev.vars`, ignorado por git; hay un
  `.dev.vars.example` sin valor.
  - Se compara en tiempo constante: los SHA-256 de ambos con
    `crypto.subtle.timingSafeEqual`, así que tampoco se filtra la longitud.
  - Sin token, con uno de menos de 32 caracteres o con uno incorrecto, la ruta responde
    **exactamente** el 404 genérico de cualquier ruta desconocida.
- **Script** (`pnpm seed`, en `tools/dev-seed`):
  - lee `local/*.myzum.yaml` con YAML 1.2 core, sin etiquetas propias, sin merge keys y
    con un máximo de alias;
  - valida **todos** los archivos con `parsePageConfig`, y solo si todos son válidos
    envía alguno;
  - el Worker vuelve a validar, con el mismo `putPageConfig` que usará el editor;
  - el token solo se envía a `http://localhost`, `127.0.0.1` o `[::1]`: se compara de
    forma exacta con el hostname ya analizado y se rechazan las credenciales en la URL;
  - el token va solo en la cabecera `Authorization`, nunca en la URL ni en los logs;
  - `redirect: 'error'`: una redirección (301 a 308) no se sigue, así que el cuerpo y el
    token no llegan a otro host.
- **Cuenta local:** se crea con un id de GitHub ficticio derivado del slug, y el login es
  el `ownerLogin` de la config.

### Alerta de CodeQL (procedimiento del ADR 0013)

`js/file-access-to-http` avisa de que `tools/dev-seed/src/seed.ts` (`sendSeed`) envía datos leídos de
un archivo por la red. Es justo su función, así que la alerta se **descarta a mano como
"won't fix"**, sin excluir rutas ni reglas. Los motivos:

- Es un script de desarrollo que no se despliega.
- Solo envía a `http://localhost`, `127.0.0.1` o `[::1]`, sin credenciales y sin seguir
  redirecciones. Lo comprueban `assertLocalUrl` y `redirect: 'error'`, con tests contra
  servidores reales.
- Lo enviado es la config del propio dueño, validada antes con `parsePageConfig`.

## Alternativas consideradas

- **Flag de entorno en el Worker de producción** (`ENABLE_SEED=1`): el código seguiría
  en el bundle, a una variable de distancia de producción.
- **Escribir directamente en el estado local de Miniflare**: acopla el script a detalles
  internos y se salta la validación del Worker.
- **Un segundo `wrangler.dev.jsonc`**: duplica bindings y migraciones, que acabarían
  desincronizados.

## Consecuencias

- `pnpm check` construye el bundle en cada ejecución, unos segundos más.
- Nueva dependencia de desarrollo, solo en `tools/dev-seed`: `yaml` 2.9.1 (ISC, sin
  dependencias ni scripts de instalación, publicada el 2026-09-11).
- Workerd solo admite manejadores y clases como exportaciones del módulo de entrada:
  `dev-entry.ts` solo exporta `default` y `PageDO`, y hay un test que lo fija.
