/**
 * Punto de entrada SOLO de desarrollo (ADR 0016). Lo usa `wrangler.dev.jsonc`; el de
 * producción (`index.ts`, `wrangler.jsonc`) nunca lo importa, y un test comprueba que
 * nada de este archivo acaba en el bundle de producción.
 *
 * Añade `POST /__dev/seed/:slug`: crea (si falta) la cuenta y la página de ese slug en
 * el D1 local y guarda la config en su PageDO. Exige `DEV_SEED_TOKEN` de `.dev.vars`;
 * sin token o con uno incorrecto responde exactamente como cualquier ruta desconocida.
 */
import { createApp } from './app.ts';
import { devFetch } from './dev/github.ts';
import { addDevSeedRoute } from './dev/seed.ts';

// Wrangler exige que el módulo de entrada exporte solo manejadores y clases.
export { PageDO } from './page/page-do.ts';

export default addDevSeedRoute(createApp(devFetch));
