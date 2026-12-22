# ADR 0015: Página pública: lista blanca en el DO, caché privada y modo decidido por el servidor

- **Estado:** Aceptada
- **Fecha:** 2026-12-16

## Contexto

`GET /api/p/:slug` es la primera respuesta que llega a visitantes anónimos. La config
de una página contiene datos que nunca deben salir: el `ownerLogin`, los orígenes
(`repoId`, si el repo es privado, el workflow de release), los proyectos ocultos y los
ids internos (`pageId`, `accountId`). Además, a partir de M3 lo que ve un visitante
dependerá de su modo (completo, seguro o simulación).

## Decisión

- **Lista blanca dentro del DO.** `PageDO.getPublicPage()` construye un objeto nuevo,
  campo a campo, y lo valida con el esquema `.strict()` `publicPage` de `@myzum/shared`.
  Si la validación falla, responde `null` y registra solo el tipo de error. Campos que salen:
  - **página:** `slug`, `displayName`, `title`, `tagline`, `theme` y `defaultMode`;
  - **cada proyecto público, ya ordenado:** `id`, `name`, `summary`, `preset`, `rooms`
    y `agents`.

  Todo lo demás queda fuera, incluido el número de proyectos ocultos. Cada campo nuevo
  se añade al esquema, a la proyección y a los canarios.

- **`project.id` lo elige el dueño** (o, en el editor de M6, se genera al azar). Nunca se
  deriva del repo, cuyo nombre ni siquiera está en la config. No puede ser solo dígitos,
  para que no coincida con un `repoId`.
- **`theme.font` es un enum cerrado**: nunca una URL ni texto libre. Los colores solo
  admiten `#rrggbb`.
- **El modo de visita lo decide siempre el servidor.** `defaultMode` es solo informativo
  para el cliente. Ningún parámetro de la petición (query, cabecera o cuerpo) puede pedir
  un modo más permisivo que el que el servidor asigna; la ruta ignora la query y un test
  lo comprueba. **Es un requisito para M3**: el modo saldrá de la config del dueño o de un
  enlace compartido válido (ADR 0004), nunca de lo que diga el cliente.
- **Misma respuesta 404** (cuerpo y cabeceras idénticos a los de cualquier ruta
  desconocida) en todos estos casos: slug inexistente, reservado o inválido, página sin
  config y config guardada que ya no es válida.
  - Los slugs reservados e inválidos responden sin consultar D1, así que tardan un poco
    menos. Lo aceptamos porque la lista de reservados es pública y el formato del slug
    también.
- **Cero escrituras por visita.** D1 solo ejecuta `SELECT` y el DO solo lee. El esquema
  del DO se crea en la primera escritura, no al arrancar, así que visitar una página sin
  config no crea nada. Los tests envuelven D1 y comparan el tamaño y las filas del DO
  antes y después.
- **Un proyecto con un repo privado no sale sin permiso explícito** (2026-12-22, auditoría de
  M4b): `visibility` vale `public` por defecto, así que además hace falta `privateOptIn: true`
  en cada origen privado.
- **`Cache-Control: private, max-age=60`**: nunca una caché compartida. Desde M3, si se
  introduce una caché compartida (Cache API o CDN), **la clave tiene que incluir el modo
  de visita**; si no, un visitante en modo completo podría servir su vista a uno en modo
  seguro.

## Comportamiento conocido

- Con `max-age=60`, **un proyecto recién ocultado puede seguir viéndose hasta 60 s** en el
  navegador de un visitante que ya había cargado la página, que puede volver a usar su
  copia sin preguntar. No afecta a otros visitantes, porque no hay caché compartida. Si
  el dueño necesita retirar algo al instante, la respuesta es acortar `max-age` (o
  pasar a `no-cache` con ETag), no una caché compartida.

## Alternativas consideradas

- **Filtrar la config quitando campos (lista negra)**: un campo nuevo saldría por
  defecto.
- **`public, s-maxage` en el borde**: ahorra peticiones, pero mezclaría modos a partir de
  M3 y alargaría el tiempo de retirada.
- **Proyectar en el Worker en vez de en el DO**: la config entera cruzaría el RPC en cada
  visita; en el DO solo sale la vista pública.

## Consecuencias

- Los canarios cubren `ownerLogin`, `releaseWorkflow`, `repoId`, los proyectos ocultos,
  `pageId` y `accountId`, además de los nombres de los campos excluidos.
- El primer `putConfig` crea el esquema del DO; las migraciones futuras de esa tabla irán
  en `blockConcurrencyWhile`.
