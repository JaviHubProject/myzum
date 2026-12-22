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

- **`@cloudflare/workers-types` va emparejado con `wrangler`**: Dependabot lo ignora y
  `pnpm repo:check` falla si no coincide con la versión que fija `wrangler`. Al subir
  `wrangler`, sube `workers-types` a esa misma versión en el mismo PR.
- **`@cloudflare/vitest-pool-workers` está obsoleto** y se sustituyó por
  `@cloudflare/vitest-plugin` (informe en `docs/security/`). No queda la doble copia de
  `wrangler`/`workerd` ni `miniflare` alpha: el plugin usa la misma `miniflare` que
  `wrangler`. Al actualizar uno, actualiza el otro a la pareja compatible.
- **Cambiar a "Simulación" es solo una forma de mirar** (auditoría de M4a): quien tiene
  asignado "completo" o "seguro" ya ha recibido los datos de su modo. Hoy el texto no promete
  otra cosa. **Cuando haya sockets (M5)**, elegir simulación tiene que pedir ese modo al
  servidor y cerrar el socket anterior.
