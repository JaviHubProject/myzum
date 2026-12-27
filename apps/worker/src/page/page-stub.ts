import type { PageId } from '@myzum/shared';
import type { Env } from '../app.ts';
import { byteLength, MAX_CONFIG_BYTES } from './config-input.ts';
import { HASH_HEADER } from './page-do.ts';
import type { PageDO, PutConfigResult } from './page-do.ts';

/**
 * La ÚNICA forma de llegar a un PageDO (ADR 0001; ESLint impide usar `env.PAGE` fuera de
 * este archivo). Exige un `PageId`, que solo se obtiene del índice de D1: ningún dato
 * del cliente puede direccionar un DO.
 */
export function pageStub(env: Env, id: PageId): DurableObjectStub<PageDO> {
  return env.PAGE.get(env.PAGE.idFromName(id));
}

/** Guarda la config de una página; los cuerpos grandes no llegan a despertar al DO. */
export async function putPageConfig(env: Env, id: PageId, raw: string): Promise<PutConfigResult> {
  if (byteLength(raw) > MAX_CONFIG_BYTES) return { ok: false, error: 'too_large' };
  return pageStub(env, id).putConfig(raw);
}

/**
 * Abre el directo de una página. Es una petición nueva, no la de quien visita: al Durable Object
 * solo le llega el SHA-256 del código, ni la dirección, ni las cookies, ni nada que describa a nadie
 * (regla 9).
 */
export function openLive(env: Env, id: PageId, hash: string): Promise<Response> {
  return pageStub(env, id).fetch('https://page/live', {
    headers: { Upgrade: 'websocket', [HASH_HEADER]: hash },
  });
}
