# ADR 0001: Un Durable Object por página, con el pageId sacado de la sesión

- **Estado:** Aceptada (revisada el 2026-12-16: `pageId` aleatorio de 128 bits en vez de ULID)
- **Fecha:** 2026-12-16

## Contexto

Myzum es multi-tenant: cada persona tiene su página con configuración, eventos e historial,
y visitantes conectados en tiempo real. El fallo más grave posible es que un usuario lea o
modifique datos de otro. En una base de datos compartida, el aislamiento depende de que
cada consulta lleve su `WHERE page_id = ?` correcto. Basta un olvido para que haya una
fuga.

## Decisión

- Cada página Myzum vive en su propio **Durable Object con SQLite** (`PageDO`), con su
  propio almacenamiento. Los datos de un usuario no comparten tablas con los de otro.
- El DO se direcciona con `idFromName(pageId)`, donde `pageId` son **128 bits aleatorios**
  de `crypto.getRandomValues` en hex (32 caracteres), nunca el slug (que puede cambiar y
  es público). No es un ULID: un ULID lleva la fecha de creación en sus primeros
  caracteres y ordena las páginas por antigüedad, lo que revelaría cuándo se creó cada
  cuenta. El `pageId` nunca aparece en respuestas públicas.
- **La API del dueño nunca acepta un `pageId` del cliente.** Lo obtiene de la sesión:
  `sesión → account_id → pages.id` en D1. Las rutas públicas resuelven
  `slug → pageId` y solo dan acceso de lectura proyectada según el modo.
- D1 contiene solo el índice global: cuentas, slugs, enlaces compartidos, instalaciones y
  sesiones.

## Alternativas consideradas

- **Una sola D1 con `page_id` en cada tabla**: más simple de consultar entre usuarios,
  pero el aislamiento queda a merced de cada consulta. Además, D1 no mantiene WebSockets.
- **Un DO por proyecto**: aísla más fino, pero multiplica las conexiones por visitante y
  complica el hub, que necesita el estado de todos los proyectos de la página.

## Consecuencias

- El aislamiento es estructural: el código que atiende a la página A no tiene ninguna
  referencia al almacenamiento de B.
- El DO es además el punto natural para la redacción por modo y para las conexiones en
  tiempo real de los visitantes de esa página.
- Las consultas globales (moderación, métricas de la instancia) requieren recorrer D1 o
  fan-out a DOs. Es aceptable porque son raras y de administración.
- Los ids de cuenta siguen el mismo formato. D1 y la aplicación validan el formato
  (CHECK y esquema `pageId`), todo SQL es un literal con `.bind()` (regla de ESLint) y un
  test canario falla si alguna tabla guarda emails, IPs, user-agents o secretos en claro.
- Hay que probarlo: tests de aislamiento con dos cuentas que intentan leer y escribir la
  una en la otra por cada endpoint del dueño (MVP, M2/M6).
