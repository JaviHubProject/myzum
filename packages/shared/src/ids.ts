import { z } from 'zod';

/**
 * Rutas de primer nivel que no pueden ser el slug de una página, porque las usa la
 * plataforma o podrían confundirse con páginas oficiales.
 */
export const RESERVED_SLUGS = new Set([
  'about',
  'admin',
  'api',
  'app',
  'assets',
  'auth',
  'dashboard',
  'docs',
  'favicon.ico',
  'health',
  'help',
  'login',
  'logout',
  'myzum',
  'new',
  'oauth',
  'official',
  'p',
  'privacy',
  'robots.txt',
  's',
  'security',
  'settings',
  'signup',
  'static',
  'status',
  'support',
  'terms',
  'u',
  'webhooks',
  'ws',
  'www',
]);

/** Slug público de una página: minúsculas, dígitos y guiones; 3–32 caracteres. */
export const pageSlug = z
  .string()
  .regex(/^[a-z0-9](?:[a-z0-9-]{1,30})[a-z0-9]$/, 'slug: a-z, 0-9 y guiones, 3-32')
  .refine((s) => !s.includes('--'), 'slug: sin guiones dobles')
  .refine((s) => !RESERVED_SLUGS.has(s), 'slug reservado');

/** Identificador local (proyecto, sala, agente): estable, legible, apto para URLs. */
export const localId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/, 'id: a-z, 0-9 y guiones');

/** Login público de GitHub (reglas de GitHub: 1-39, alfanumérico y guiones no dobles). */
export const githubLogin = z
  .string()
  .regex(/^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/, 'login de GitHub');

/** SHA de commit completo. */
export const commitSha = z.string().regex(/^[0-9a-f]{40}$/);

/** Marca de tiempo en milisegundos desde epoch (entero no negativo). */
export const epochMs = z.number().int().nonnegative();
