# Deuda técnica

<!-- El Jefe apunta aquí lo que se deja para más adelante, con motivo y condición de salida. -->

- **Versiones mayores ignoradas en Dependabot** (`.github/dependabot.yml`):
  - `vitest` 5: ya no lo bloquea el pool de tests (`@cloudflare/vitest-plugin` admite
    `^4.1 || ^5`); revisar en un PR propio que el resto de la cadena lo soporte.
  - `typescript` 7: hasta que `typescript-eslint` lo soporte.
  - `@types/node` > 24: hasta que la CI pase a Node 26.
  - `hono` 5: mayor publicada el 2026-12-08 con varios parches seguidos; se adopta en
    un PR propio cuando se decida.

  Cuando se cumpla la condición, se quita el `ignore` correspondiente y se actualiza en
  un PR propio.

- **`safeText` no rechaza algunos caracteres invisibles** (revisión de M6a): U+061C, U+2028, U+2029,
  U+00AD y U+E0000–U+E007F. No abren nada, porque todo se pinta como texto, pero pueden confundir.
  Ampliar la lista en un PR propio, comprobando antes que ninguna config guardada los lleva.

- **`@cloudflare/workers-types` va emparejado con `wrangler`**: Dependabot lo ignora y
  `pnpm repo:check` falla si no coincide con la versión que fija `wrangler`. Al subir
  `wrangler`, sube `workers-types` a esa misma versión en el mismo PR.
- **`@cloudflare/vitest-pool-workers` está obsoleto** y se sustituyó por
  `@cloudflare/vitest-plugin` (informe en `docs/security/`). No queda la doble copia de
  `wrangler`/`workerd` ni `miniflare` alpha: el plugin usa la misma `miniflare` que
  `wrangler`. Al actualizar uno, actualiza el otro a la pareja compatible.
- **Fluidez sin medir en equipos reales** (M4a): el entorno del agente no tiene GPU. Objetivo: 60
  fps en un portátil normal y 30 en un móvil medio. Se cierra con una prueba del Director.
- **El servicio y un `pnpm site:deploy` a mano no se esperan** (ADR 0033): si coinciden, el servicio
  puede volver a subir lo publicado antes. Solo sale contenido ya aprobado. Un bloqueo común en la
  carpeta de estado lo cierra.
- **Las actualizaciones del servicio se instalan sobre la misma carpeta** (ADR 0033): un corte a
  mitad obliga a repetir `--install`. Preparar cada versión en otra carpeta y cambiar al final.
- **Quien pierde la invitación no puede entrar a borrar su cuenta** (ADR 0037): tiene que pedírselo a quien
  lleva la instancia. Una sesión que solo deje copiar y borrar lo cierra; hace falta antes de abrir una
  instancia a mucha gente.
- **Una cuenta que abuse a propósito puede gastar la cuota de escritura de todas** (auditoría de M6b):
  borrarse y volver estrena los topes diarios, y poner y quitar cientos de repos en la App no tiene tope.
  Falta uno por persona, en D1, antes de abrir una instancia a mucha gente. Al borrar la cuenta tampoco se
  conservan las denuncias pendientes.
- **Nada comprueba que una migración "solo añade"** (ADR 0038): la 0003 y la 0004 lo cumplen. Un test que lea
  los `.sql` y rechace `DROP`, `RENAME` y columnas obligatorias sin valor lo cierra.
- **Un repo que pasa de público a privado no esconde su edificio** (ADR 0034, 0042): se borran su historial y sus
  datos, pero lo guardado (nombre, descripción y enlace al código) sigue publicado hasta que su dueño lo cambie. Era
  público cuando lo puso. Retenerlo en la proyección con lo que dice GitHub lo cierra.
