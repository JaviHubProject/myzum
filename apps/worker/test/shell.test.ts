import { env, exports } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/app.ts';

const BASE = 'https://myzum.test';

describe('GET /p/:slug sirve la web compilada (ADR 0025)', () => {
  it('es HTML con la CSP completa y se revalida siempre', async () => {
    const res = await exports.default.fetch(`${BASE}/p/ada-demo`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(res.headers.get('Cache-Control')).toBe('no-cache');
    const csp = res.headers.get('Content-Security-Policy') ?? '';
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval';");
    expect(csp).toContain("connect-src 'self' wss://myzum.test;");
    expect(csp).toContain("require-trusted-types-for 'script'; trusted-types 'none'");
    expect(await res.text()).toContain('<div id="app">');
  });

  it('es idéntico exista o no la página, y no repite nada de la URL', async () => {
    const get = async (path: string) => {
      const res = await exports.default.fetch(`${BASE}${path}`);
      return [res.status, [...res.headers].sort(), await res.text()];
    };
    const base = await get('/p/ada-demo');
    for (const path of ['/p/no-existe', '/p/admin', '/p/%3Cscript%3E', '/p/CANARY?x=CANARY']) {
      expect(await get(path), path).toEqual(base);
    }
    expect(JSON.stringify(base)).not.toContain('CANARY');
  });

  it('no consulta D1 ni despierta ningún Durable Object', async () => {
    const touched: string[] = [];
    const spy = (name: string) =>
      new Proxy({}, { get: (_t, key) => (touched.push(`${name}.${String(key)}`), undefined) });
    const bindings = {
      ALLOWED_HOSTS: 'myzum.test',
      ASSETS: env.ASSETS,
      DB: spy('DB'),
      PAGE: spy('PAGE'),
    } as unknown as Env;
    const res = await createApp().request(`${BASE}/p/ada-demo`, {}, bindings);
    expect(res.status).toBe(200);
    expect(touched).toEqual([]);
  });

  it('no pasa ninguna cabecera de los estáticos', async () => {
    const ASSETS = {
      fetch: async () =>
        new Response('<p>hola</p>', {
          headers: { 'Content-Security-Policy': 'x', 'Set-Cookie': 'a=b', 'X-Extra': '1' },
        }),
    } as unknown as Fetcher;
    const bindings: Partial<Env> = { ALLOWED_HOSTS: 'myzum.test', ASSETS };
    const res = await createApp().request(`${BASE}/p/ada-demo`, {}, bindings);
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
    expect(res.headers.get('Set-Cookie')).toBeNull();
    expect(res.headers.get('X-Extra')).toBeNull();
  });

  it('sin la web compilada da el 500 genérico', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const ASSETS = { fetch: async () => new Response('', { status: 404 }) } as unknown as Fetcher;
    const bindings: Partial<Env> = { ALLOWED_HOSTS: 'myzum.test', ASSETS };
    const res = await createApp().request(`${BASE}/p/ada-demo`, {}, bindings);
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ error: 'internal' });
    log.mockRestore();
  });

  it('un host fuera de la lista no recibe el HTML', async () => {
    const res = await exports.default.fetch('https://evil.test/p/ada-demo');
    expect(res.status).toBe(421);
    expect(await res.text()).toBe('{"error":"misdirected"}');
  });

  it.each(['/index.html', '/_headers', '/p', '/p/ada-demo/', '/p/ada-demo/index.html'])(
    '%s no es una ruta',
    async (path) => {
      const res = await exports.default.fetch(`${BASE}${path}`);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    },
  );
});
