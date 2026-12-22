import { pageSlug } from '@myzum/shared';
import { createBase, notFound, PUBLIC_PAGE_CACHE } from './base.ts';
import type { BaseEnv } from './base.ts';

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
  // Cada página tiene su HTML, con su título para las vistas previas; el resto, el genérico.
  const app = createBase<SiteEnv>((raw) => {
    const slug = pageSlug.safeParse(raw);
    return [...(slug.success ? [`/pages/${slug.data}.html`] : []), '/index.html'];
  });

  app.get('/', (c) => {
    const home = pageSlug.safeParse(c.env.HOME_SLUG);
    return home.success ? c.redirect(`/p/${home.data}`, 302) : notFound(c);
  });

  app.get('/api/p/:slug', async (c) => {
    // El slug validado es lo único que entra en la ruta: ni barras, ni puntos.
    const slug = pageSlug.safeParse(c.req.param('slug'));
    if (!slug.success) return notFound(c);
    const file = await c.env.ASSETS.fetch(new URL(`/pages/${slug.data}.json`, c.req.url));
    if (!file.ok || !file.body) return notFound(c);
    return c.body(file.body, 200, { 'Content-Type': 'application/json', ...PUBLIC_PAGE_CACHE });
  });

  // El CV: el PDF, siempre como descarga, y sus páginas en imagen. Mismo cuidado con la ruta.
  app.get('/cv/:slug/:file', async (c) => {
    const slug = pageSlug.safeParse(c.req.param('slug'));
    const page = /^([1-4])\.png$/.exec(c.req.param('file'))?.[1];
    const pdf = c.req.param('file') === 'cv.pdf';
    if (!slug.success || (!page && !pdf)) return notFound(c);
    const path = `/pages/${slug.data}.cv${page ? `-${page}.png` : '.pdf'}`;
    const file = await c.env.ASSETS.fetch(new URL(path, c.req.url));
    if (!file.ok || !file.body) return notFound(c);
    return c.body(file.body, 200, {
      ...PUBLIC_PAGE_CACHE,
      'Content-Type': page ? 'image/png' : 'application/pdf',
      ...(pdf && { 'Content-Disposition': `attachment; filename="cv-${slug.data}.pdf"` }),
    });
  });

  return app;
}
