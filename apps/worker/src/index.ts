import { createApp } from './app.ts';

// Las clases de Durable Object se exportan desde el punto de entrada (Wrangler).
export { PageDO } from './page/page-do.ts';

/** Punto de entrada de producción. Nunca importa código solo de desarrollo (PR 6). */
export default createApp();
