import { exports } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/app.ts';
import { buildCsp } from '../src/security/headers.ts';
import { allowedHostOf, parseAllowedHosts } from '../src/security/host.ts';

/** CSP del ADR 0010, copiada literalmente: si el código se desvía del ADR, falla. */
const CSP_HTTPS =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; " +
  "img-src 'self' blob: data:; font-src 'self'; connect-src 'self' wss://myzum.test; " +
  "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; " +
  "upgrade-insecure-requests; require-trusted-types-for 'script'; trusted-types 'none'";

const COMMON = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'x-frame-options': 'DENY',
  'permissions-policy':
    'accelerometer=(), browsing-topics=(), camera=(), display-capture=(), geolocation=(), ' +
    'gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()',
};

function expectCommonHeaders(res: Response) {
  for (const [name, value] of Object.entries(COMMON)) {
    expect(res.headers.get(name), name).toBe(value);
  }
  const csp = res.headers.get('content-security-policy') ?? '';
  expect(csp).not.toMatch(/'unsafe-inline'|'unsafe-eval'|\*/);
  return csp;
}

/** App con una ruta que lanza, para comprobar las cabeceras del 500. */
function appWithBoom() {
  const app = createApp();
  app.get('/boom', () => {
    throw new Error('boom');
  });
  return app;
}

describe('cabeceras en todas las respuestas (integración en workerd)', () => {
  it.each([
    ['200', 'https://myzum.test/health', 'GET', 200],
    ['404', 'https://myzum.test/no-existe', 'GET', 404],
    ['404 por método', 'https://myzum.test/health', 'POST', 404],
  ])('%s: CSP exacta, HSTS y resto de cabeceras', async (_c, url, method, status) => {
    const res = await exports.default.fetch(url, { method });
    expect(res.status).toBe(status);
    expect(expectCommonHeaders(res)).toBe(CSP_HTTPS);
    expect(res.headers.get('strict-transport-security')).toBe('max-age=31536000');
  });

  it('500: mismas cabeceras', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const env: Partial<Env> = { ALLOWED_HOSTS: 'myzum.test', HSTS_HOST: 'myzum.test' };
    const res = await appWithBoom().request('https://myzum.test/boom', {}, env);
    expect(res.status).toBe(500);
    expect(expectCommonHeaders(res)).toBe(CSP_HTTPS);
    expect(res.headers.get('strict-transport-security')).toBe('max-age=31536000');
  });
});

describe('lista blanca de Host', () => {
  it.each([
    'https://evil.test/health',
    'https://myzum.test.evil.test/health',
    'https://evil.test.myzum.test/health',
    'https://myzum.test:8443/health',
    'https://127.0.0.1/health',
  ])('%s da 421 genérico, con cabeceras y sin host en la CSP', async (url) => {
    const res = await exports.default.fetch(url);
    expect(res.status).toBe(421);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'misdirected' });
    expect(text).not.toContain('evil');
    const csp = expectCommonHeaders(res);
    expect(csp).toContain("connect-src 'self';");
    expect(csp).not.toMatch(/wss?:\/\//);
    expect(res.headers.get('strict-transport-security')).toBeNull();
  });

  it('acepta el host permitido aunque venga en mayúsculas o con el puerto por defecto', async () => {
    for (const url of ['https://MYZUM.TEST/health', 'https://myzum.test:443/health']) {
      expect((await exports.default.fetch(url)).status, url).toBe(200);
    }
  });

  it('una cabecera Host falsa no sirve para colarse', async () => {
    const app = createApp();
    const env: Partial<Env> = { ALLOWED_HOSTS: 'myzum.test' };
    const res = await app.request(
      'https://evil.test/health',
      { headers: { Host: 'myzum.test' } },
      env,
    );
    expect(res.status).toBe(421);
  });

  it('sin lista configurada, todo se rechaza (fail closed)', async () => {
    const app = createApp();
    for (const env of [{}, { ALLOWED_HOSTS: '' }, { ALLOWED_HOSTS: ' , ' }] as Partial<Env>[]) {
      expect((await app.request('https://myzum.test/health', {}, env)).status).toBe(421);
    }
  });

  it('las entradas que no son hosts se descartan: no pueden inyectar en la CSP', () => {
    const allowed = parseAllowedHosts(
      "myzum.test, evil.test; script-src *, a b, *.example.com, 'self', https://x.test, ",
    );
    expect([...allowed]).toEqual(['myzum.test']);
    expect(allowedHostOf(new URL('https://myzum.test/'), allowed)).toBe('myzum.test');
  });

  it('buildCsp rechaza un host inseguro aunque llegara por error', () => {
    expect(() =>
      buildCsp({ host: "x.test; script-src 'unsafe-inline'", secure: true, hstsHost: null }),
    ).toThrow();
  });
});

describe('HSTS y modo local', () => {
  const app = createApp();

  it('sin dominio configurado no hay HSTS', async () => {
    const res = await app.request('https://myzum.test/health', {}, { ALLOWED_HOSTS: 'myzum.test' });
    expect(res.status).toBe(200);
    expect(res.headers.get('strict-transport-security')).toBeNull();
  });

  it('con dominio configurado, HSTS solo en ese host', async () => {
    const env: Partial<Env> = { ALLOWED_HOSTS: 'myzum.test,otro.test', HSTS_HOST: 'myzum.test' };
    const own = await app.request('https://myzum.test/health', {}, env);
    const other = await app.request('https://otro.test/health', {}, env);
    expect(own.headers.get('strict-transport-security')).toBe('max-age=31536000');
    expect(other.headers.get('strict-transport-security')).toBeNull();
  });

  it('por http (desarrollo local): ws://, sin upgrade-insecure-requests ni HSTS', async () => {
    const env: Partial<Env> = { ALLOWED_HOSTS: 'localhost:8787', HSTS_HOST: 'localhost:8787' };
    const res = await app.request('http://localhost:8787/health', {}, env);
    expect(res.status).toBe(200);
    const csp = res.headers.get('content-security-policy') ?? '';
    expect(csp).toContain("connect-src 'self' ws://localhost:8787;");
    expect(csp).not.toContain('upgrade-insecure-requests');
    expect(res.headers.get('strict-transport-security')).toBeNull();
  });
});
