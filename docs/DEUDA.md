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
- **Cambiar a "Simulación" es solo una forma de mirar** (auditoría de M4a): quien tiene
  asignado "completo" o "seguro" ya ha recibido los datos de su modo. Hoy el texto no promete
  otra cosa. **Cuando haya sockets (M5)**, elegir simulación tiene que pedir ese modo al
  servidor y cerrar el socket anterior.
- **Fluidez sin medir en equipos reales** (M4a): el entorno del agente no tiene GPU. Objetivo: 60
  fps en un portátil normal y 30 en un móvil medio. Se cierra con una prueba del Director.
- **ESLint mira los temporales de Wrangler** (`apps/worker/.wrangler/tmp`) si `wrangler dev` se
  corta a medias, y `pnpm lint` falla hasta que se borran. Añadir `**/.wrangler/**` a los
  ignorados en el próximo PR que tenga `eslint.config.js` entre sus zonas de control.
- **La regla de ESLint que aísla el simulador no ve un `import()`** (auditoría de M3a): lo cubren
  los tests de los bundles. Añadir un selector `ImportExpression` en el mismo PR que lo anterior.
- **Guardar y borrar no tienen límite de frecuencia** (ADR 0030): una persona invitada, o una sesión
  robada, puede gastar la cuota diaria de todas las páginas. Hay que ponerlo antes del registro
  abierto (M7a).
- **El servicio y un `pnpm site:deploy` a mano no se esperan** (ADR 0033): si coinciden, el servicio
  puede volver a subir lo publicado antes. Solo sale contenido ya aprobado. Un bloqueo común en la
  carpeta de estado lo cierra.
- **Las actualizaciones del servicio se instalan sobre la misma carpeta** (ADR 0033): un corte a
  mitad obliga a repetir `--install`. Preparar cada versión en otra carpeta y cambiar al final.
