# Informe: `trustPolicy` bloquea `@cloudflare/vitest-pool-workers@0.23.0`

- **Fecha:** 2026-12-16
- **Resultado:** falso positivo correcto. No había compromiso, pero el paquete estaba
  obsoleto. Se sustituye por su sucesor y no se relaja ninguna política.

## Qué saltó

Al añadir las dependencias del Worker (M2, PR 1), `pnpm install` falló con:

```
Failed to resolve dependency: High-risk trust downgrade for
"@cloudflare/vitest-pool-workers@0.23.0" (possible package takeover)
```

Lo produce `trustPolicy: no-downgrade` (ADR 0008).

## Por qué

| Versiones       | Publicada por                       | Procedencia (atestación) |
| --------------- | ----------------------------------- | ------------------------ |
| 0.20.2 – 0.22.0 | GitHub Actions (trusted publishing) | Sí                       |
| 0.23.0          | cuenta `wrangler-publisher`         | No                       |

La 0.23.0 salió dos meses después de la 0.22.0, desde una cuenta personal y sin
procedencia. Es el patrón de una cuenta de publicador robada, que es justo lo que la
política está para detectar.

## Cómo se investigó (sin ejecutar código del paquete)

1. Metadatos del registro de npm: publicador, `trustedPublisher`, atestaciones,
   dependencias y scripts de instalación de cada versión.
2. Descarga de los tarballs 0.22.0 y 0.23.0 a un directorio temporal aislado, sin
   instalarlos ni importarlos, y `diff` de su contenido:
   - `package.json`: idéntico salvo la versión (mismas dependencias, sin scripts).
   - Código: el único cambio funcional es un `console.warn` que avisa de que el paquete
     se ha renombrado a `@cloudflare/vitest-plugin` y no recibirá más actualizaciones.
   - Búsqueda en el diff de red, procesos hijo, `process.env`, `eval` o código
     ofuscado: nada.
3. Revisión del sucesor `@cloudflare/vitest-plugin`: todas sus versiones se publican con
   trusted publishing y atestación desde el repositorio `cloudflare/workers-sdk`.

## Decisión

- Usar `@cloudflare/vitest-plugin@1.11.1` (publicada el 2026-12-08, con procedencia).
  Además usa la misma `miniflare` que `wrangler@4.172.1`, así que no hay una segunda copia
  de `wrangler` y `workerd` ni versiones alpha, como habría pasado con el paquete antiguo.
- **No** se relaja `trustPolicy` ni se añade ninguna excepción.
- Verificación tras instalar: `pnpm audit signatures` dio 365/365 paquetes con firma del
  registro verificada, y `pnpm audit` (prod y dev) no encontró vulnerabilidades conocidas.

## Lecciones

- La política funcionó como se esperaba: paró la instalación y obligó a mirar.
- Un aviso de este tipo se resuelve leyendo metadatos y comparando tarballs, nunca
  instalando "a ver qué pasa".
- Un salto de procedencia también puede indicar que el paquete está abandonado; en ese
  caso, lo correcto es cambiar al paquete mantenido.
