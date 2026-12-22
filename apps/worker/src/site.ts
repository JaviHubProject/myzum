import { pageSlug } from '@myzum/shared';
import { createBase, notFound, PUBLIC_PAGE_CACHE } from './app.ts';
import type { BaseEnv } from './app.ts';

/** Bindings del sitio personal (ADR 0027): ni D1, ni Durable Objects, ni secretos. */
export interface SiteEnv extends BaseEnv {
  /** Página a la que lleva `/`. */
  HOME_SLUG?: string;
}

/**
 * Myzum de una sola persona. Sirve páginas que `pnpm site:build` ya proyectó y validó en su
 * equipo: aquí solo se leen archivos, y no hay ninguna ruta que escriba.
 */
export function createSite() {
  const app = createBase<SiteEnv>();

  app.get('/', (c) => {
    const home = pageSlug.safeParse(c.env.HOME_SLUG);
    return home.success ? c.redirect(`/p/${home.data}`, 302) : notFound(c);
  });

  app.get('/api/p/:slug', async (c) => {
    // El slug validado es lo único que entra en la ruta: ni barras, ni puntos.
    const slug = pageSlug.safeParse(c.req.param('slug'));
    if (!slug.success) return notFound(c);
    const file = await c.env.ASSETS.fetch(new URL(`/assets/pages/${slug.data}.json`, c.req.url));
    if (!file.ok || !file.body) return notFound(c);
    return c.body(file.body, 200, { 'Content-Type': 'application/json', ...PUBLIC_PAGE_CACHE });
  });

  return app;
}
