import type { PageId } from '@myzum/shared';
import type { Env } from '../app.ts';
import { byteLength, MAX_CONFIG_BYTES } from './config-input.ts';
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
