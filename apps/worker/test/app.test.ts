import { exports } from 'cloudflare:workers';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/app.ts';
import type { ErrorBody } from '../src/base.ts';

const ENV: Partial<Env> = { ALLOWED_HOSTS: 'myzum.test' };

const BASE = 'https://myzum.test';

describe('Worker (integración en workerd)', () => {
  it('GET /health responde ok sin caché', async () => {
    const res = await exports.default.fetch(`${BASE}/health`);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it.each(['/no-existe', '/health/extra', '/HEALTH', '/auth', '/auth/otra', '/api/me/otra'])(
    'una ruta desconocida (%s) da un 404 genérico',
    async (path) => {
      const res = await exports.default.fetch(`${BASE}${path}`);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    },
  );

  it('un método no previsto no revela qué rutas existen', async () => {
    const res = await exports.default.fetch(`${BASE}/health`, { method: 'POST' });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
  });
});

describe('errores no controlados', () => {
  const CANARY = 'sk_live_CANARY_7f3a9c';

  const appThatThrows = () => {
    const app = createApp();
    app.get('/boom', () => {
      throw new Error(`fallo con secreto ${CANARY} en /home/user/app.ts:12`);
    });
    return app;
  };

  it('responden 500 sin mensaje, stack ni secretos', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await appThatThrows().request(`${BASE}/boom`, {}, ENV);
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).not.toContain(CANARY);
    expect(text).not.toMatch(/at |\.ts|Error/);
    const body = JSON.parse(text) as ErrorBody;
    expect(body.error).toBe('internal');
    expect(body.errorId).toMatch(/^[0-9a-f]{32}$/);
    // El log tampoco guarda el mensaje (regla 8): solo el id y el tipo.
    expect(JSON.stringify(log.mock.calls)).not.toContain(CANARY);
    expect(log).toHaveBeenCalledWith('unhandled_error', { errorId: body.errorId, name: 'Error' });
    log.mockRestore();
  });

  it('cada error lleva un errorId distinto', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const app = appThatThrows();
    const ids = new Set<string | undefined>();
    for (let k = 0; k < 20; k++)
      ids.add(((await (await app.request(`${BASE}/boom`, {}, ENV)).json()) as ErrorBody).errorId);
    expect(ids.size).toBe(20);
  });
});
