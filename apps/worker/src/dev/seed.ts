/** Ruta de siembra local (ADR 0016). Solo la importa src/dev-entry.ts. */
import type { Hono } from 'hono';
import { notFound } from '../base.ts';
import type { Env } from '../app.ts';
import { createAccount, createPage, pageIdBySlug } from '../db/index.ts';
import { putPageConfig } from '../page/page-stub.ts';

/** Marca para el test del bundle: si aparece en producción, algo importó este archivo. */
export const DEV_ENTRY_MARKER = 'myzum-dev-entry-only';
export const DEV_SEED_PATH = '/__dev/seed/:slug';
/** Un token más corto se trata como no configurado. */
export const MIN_TOKEN_LENGTH = 32;

type DevEnv = Env & { DEV_SEED_TOKEN?: string };

const sha256 = async (s: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));

/**
 * Comparación en tiempo constante: se comparan los SHA-256 (misma longitud siempre) con
 * `timingSafeEqual`, así ni la longitud ni el primer byte distinto se filtran.
 */
export async function tokenMatches(expected: string | undefined, header: string | undefined) {
  if (!expected || expected.length < MIN_TOKEN_LENGTH) return false;
  const given = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
  const [a, b] = await Promise.all([sha256(expected), sha256(given)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

/** Id de GitHub ficticio y estable para la cuenta local de un slug (positivo, < 2^48). */
async function devGithubUserId(slug: string): Promise<number> {
  const bytes = new Uint8Array(await sha256(`dev-seed:${slug}`));
  return bytes.subarray(0, 6).reduce((n, b) => n * 256 + b, 0) + 1;
}

/** Añade la ruta de siembra a la app de producción (solo la llama dev-entry.ts). */
export function addDevSeedRoute(app: Hono<{ Bindings: Env; Variables: { host: string } }>) {
  app.post(DEV_SEED_PATH, async (c) => {
    const env = c.env as DevEnv;
    if (!(await tokenMatches(env.DEV_SEED_TOKEN, c.req.header('authorization')))) {
      return notFound(c);
    }
    const slug = c.req.param('slug');
    let id = await pageIdBySlug(env.DB, slug);
    let created = false;
    if (!id) {
      const login = c.req.header('x-myzum-owner-login') ?? 'local-owner';
      const account = await createAccount(
        env.DB,
        { githubUserId: await devGithubUserId(slug), githubLogin: login },
        Date.now(),
      );
      id = await createPage(env.DB, account, slug, Date.now());
      created = true;
    }
    const result = await putPageConfig(env, id, await c.req.text());
    return c.json({ ...result, created }, result.ok ? 200 : 400, {
      'Cache-Control': 'no-store',
      'X-Myzum-Dev': DEV_ENTRY_MARKER,
    });
  });

  return app;
}
