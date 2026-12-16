import { runInDurableObject } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/app.ts';
import { createAccount, createPage } from '../src/db/index.ts';
import { MAX_CONFIG_BYTES } from '../src/page/config-input.ts';
import { pageStub, putPageConfig } from '../src/page/page-stub.ts';
import { validConfig } from './fixtures.ts';

const NOW = Date.UTC(2026, 11, 16);
let githubId = 5000;
let n = 0;

/** Un PageId real, sacado de D1 como en producción. */
async function newPage() {
  const acc = await createAccount(env.DB, { githubUserId: githubId++, githubLogin: 'ada' }, NOW);
  return createPage(env.DB, acc, `pagina-${n++}`, NOW);
}

describe('PageDO', () => {
  it('guarda, relee y sube la revisión en cada escritura', async () => {
    const id = await newPage();
    const stub = pageStub(env, id);
    expect(await stub.getConfig()).toBeNull();
    for (const revision of [1, 2, 3]) {
      expect(await stub.putConfig(JSON.stringify(validConfig(`v${revision}`)))).toEqual({
        ok: true,
        schemaVersion: 1,
        revision,
      });
    }
    const cfg = await stub.getConfig();
    expect(cfg?.page.title.es).toBe('v3');
    expect(cfg?.page.theme.accent).toBe('#ffd24a'); // valores por defecto aplicados
  });

  it('aislamiento: lo que se escribe en A nunca se ve en B', async () => {
    const [a, b] = [await newPage(), await newPage()];
    await pageStub(env, a).putConfig(JSON.stringify(validConfig('Página A')));
    expect(await pageStub(env, b).getConfig()).toBeNull();
    await pageStub(env, b).putConfig(JSON.stringify(validConfig('Página B')));
    expect((await pageStub(env, a).getConfig())?.page.title.es).toBe('Página A');
    expect((await pageStub(env, b).getConfig())?.page.title.es).toBe('Página B');
    // Revisiones independientes.
    expect(await pageStub(env, b).putConfig(JSON.stringify(validConfig()))).toMatchObject({
      revision: 2,
    });
    expect(await pageStub(env, a).putConfig(JSON.stringify(validConfig()))).toMatchObject({
      revision: 2,
    });
  });

  it('solo acepta un PageId tipado: un string plano no compila', () => {
    const typeOnly = () => {
      // @ts-expect-error un string del cliente no es un PageId
      pageStub(env, 'a'.repeat(32));
    };
    expect(typeof typeOnly).toBe('function');
  });

  it('una config inválida no se guarda ni cambia la revisión', async () => {
    const stub = pageStub(env, await newPage());
    await stub.putConfig(JSON.stringify(validConfig('buena')));
    for (const raw of [
      '{"version":1,',
      JSON.stringify({ ...validConfig(), version: 2 }),
      JSON.stringify({ ...validConfig(), extra: 1 }),
      '{"__proto__":{"polluted":true},"version":1}',
    ]) {
      expect((await stub.putConfig(raw)).ok, raw).toBe(false);
    }
    expect((await stub.getConfig())?.page.title.es).toBe('buena');
    expect(await stub.putConfig(JSON.stringify(validConfig()))).toMatchObject({ revision: 2 });
  });

  it('lo guardado se revalida al leer: corrupto o de una versión futura da null', async () => {
    const stub = pageStub(env, await newPage());
    await stub.putConfig(JSON.stringify(validConfig()));
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const bad of ['{roto', JSON.stringify({ ...validConfig(), version: 9 })]) {
      await runInDurableObject(stub, (_instance, state) => {
        state.storage.sql.exec('UPDATE config SET json = ? WHERE id = 1', bad);
      });
      expect(await stub.getConfig()).toBeNull();
    }
    expect(JSON.stringify(log.mock.calls)).not.toContain('Ada');
    log.mockRestore();
  });

  it('el Worker rechaza una config grande sin despertar al DO', async () => {
    const id = await newPage();
    const untouchable = new Proxy({} as Env['PAGE'], {
      get: () => {
        throw new Error('no debería llegar al DO');
      },
    });
    const raw = 'x'.repeat(MAX_CONFIG_BYTES + 1);
    expect(await putPageConfig({ ...env, PAGE: untouchable } as Env, id, raw)).toEqual({
      ok: false,
      error: 'too_large',
    });
  });
});

describe('límite de cuerpo en el Worker', () => {
  it('un cuerpo mayor que el tope da 413 con las cabeceras de seguridad', async () => {
    const res = await exports.default.fetch('https://myzum.test/health', {
      method: 'POST',
      body: 'x'.repeat(MAX_CONFIG_BYTES + 1),
    });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'too_large' });
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
  });
});
