import type { AccountId } from '@myzum/shared';
import type { Context, MiddlewareHandler } from 'hono';
import { sha256Hex } from '../auth/tokens.ts';
import { NO_STORE } from '../base.ts';
import type { ErrorBody } from '../base.ts';

/** Límites de frecuencia de Cloudflare. Van en wrangler.jsonc; sin ellos no se limita (tests). */
export interface LimitEnv {
  /** Todo lo que lee cualquiera. */
  LIMIT_READ?: RateLimit;
  /** Lo que cambia algo: entrar, guardar, invitar. */
  LIMIT_WRITE?: RateLimit;
  /** Lo que casi nunca se hace: denunciar. */
  LIMIT_RARE?: RateLimit;
  /** Preguntar a GitHub, por cuenta. */
  LIMIT_GITHUB?: RateLimit;
}
type Kind = keyof LimitEnv;

/**
 * De quién se cuenta. En IPv6 cada casa recibe una red entera (/64, las cuatro primeras partes):
 * contar cada dirección por separado sería no contar.
 */
export function networkOf(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.toLowerCase().split('::');
  const parts = head ? head.split(':') : [];
  if (tail !== undefined) {
    const rest = tail ? tail.split(':').length : 0;
    while (parts.length + rest < 8) parts.push('0');
  }
  return parts
    .slice(0, 4)
    .map((p) => p.replace(/^0+(?=.)/, ''))
    .join(':');
}

/**
 * Frena a quien pide demasiado (T27, T28, T34). La dirección IP solo se usa aquí: ni se guarda
 * ni se escribe en el registro. Al contador le llega su resumen, mezclado con un secreto de esta
 * instancia y con el día: no sirve para seguir a nadie de un día a otro.
 */
export const limited =
  <E extends LimitEnv & { GITHUB_CLIENT_SECRET?: string }>(
    kind: Kind,
  ): MiddlewareHandler<{ Bindings: E }> =>
  async (c, next) => {
    const limit = c.env[kind];
    if (limit) {
      const ip = networkOf(c.req.header('CF-Connecting-IP') ?? '');
      const day = Math.floor(Date.now() / 86_400_000);
      const salt = c.env.GITHUB_CLIENT_SECRET ?? '';
      const key = await sha256Hex(`${kind}:${day}:${salt}:${ip}`);
      if (!(await limit.limit({ key })).success) return slowDown(c);
    }
    await next();
  };

/**
 * Un equipo de agentes, por su llave: aunque avise sin parar, no deja a su dueño sin poder guardar.
 * Proponer una oficina es de una vez, y cada propuesta escribe en la base de todos: `LIMIT_RARE`.
 */
export async function mayTell(
  env: LimitEnv,
  hash: string,
  kind: 'LIMIT_WRITE' | 'LIMIT_RARE',
): Promise<boolean> {
  const limit = env[kind];
  return !limit || (await limit.limit({ key: `crew:${hash}` })).success;
}

/** Lo mismo, contando por cuenta: quien ya está dentro no se esconde cambiando de red. */
export async function mayAsk(env: LimitEnv, account: AccountId): Promise<boolean> {
  const key = await sha256Hex(`github:${account}`);
  return !env.LIMIT_GITHUB || (await env.LIMIT_GITHUB.limit({ key })).success;
}

export const slowDown = (c: Context) =>
  c.json<ErrorBody>({ error: 'slow_down' }, 429, { ...NO_STORE, 'Retry-After': '60' });
