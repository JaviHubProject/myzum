import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/app.ts';
import { addDevSeedRoute, MIN_TOKEN_LENGTH, tokenMatches } from '../src/dev/seed.ts';

const createDevApp = () => addDevSeedRoute(createApp());
import * as devEntry from '../src/dev-entry.ts';
import { validConfig } from './fixtures.ts';

const TOKEN = 'f'.repeat(64);
let n = 0;

const devEnv = (token?: string) =>
  ({ ...env, ...(token !== undefined && { DEV_SEED_TOKEN: token }) }) as Env;

const seed = (slug: string, e: Env, auth?: string, body = JSON.stringify(validConfig())) =>
  createDevApp().request(
    `https://myzum.test/__dev/seed/${slug}`,
    {
      method: 'POST',
      headers: {
        ...(auth !== undefined && { authorization: auth }),
        'x-myzum-owner-login': 'ada-demo',
      },
      body,
    },
    e,
  );

const snapshot = async (r: Response) => ({
  status: r.status,
  body: await r.text(),
  headers: [...r.headers.entries()].sort(),
});

describe('dev-entry.ts', () => {
  it('solo exporta lo que workerd admite en un módulo de entrada', () => {
    expect(Object.keys(devEntry).sort()).toEqual(['PageDO', 'default']);
  });
});

describe('tokenMatches (tiempo constante)', () => {
  it('solo acepta el token exacto con Bearer', async () => {
    expect(await tokenMatches(TOKEN, `Bearer ${TOKEN}`)).toBe(true);
    for (const h of [
      undefined,
      '',
      TOKEN,
      `Bearer ${TOKEN}x`,
      `Bearer ${TOKEN.slice(1)}`,
      `bearer ${TOKEN}`,
    ]) {
      expect(await tokenMatches(TOKEN, h), String(h)).toBe(false);
    }
  });
  it('sin token o con uno corto, nunca coincide', async () => {
    expect(await tokenMatches(undefined, 'Bearer ')).toBe(false);
    expect(await tokenMatches('', 'Bearer ')).toBe(false);
    const short = 'a'.repeat(MIN_TOKEN_LENGTH - 1);
    expect(await tokenMatches(short, `Bearer ${short}`)).toBe(false);
  });
});

describe('POST /__dev/seed/:slug', () => {
  it('sin token configurado, corto o incorrecto: igual que cualquier 404', async () => {
    const reference = await snapshot(
      await createApp().request('https://myzum.test/no-existe', {}, env),
    );
    const cases: [Env, string | undefined][] = [
      [devEnv(), `Bearer ${TOKEN}`],
      [devEnv(''), 'Bearer '],
      [devEnv('a'.repeat(10)), `Bearer ${'a'.repeat(10)}`],
      [devEnv(TOKEN), undefined],
      [devEnv(TOKEN), `Bearer ${'0'.repeat(64)}`],
    ];
    for (const [e, auth] of cases) {
      expect(await snapshot(await seed(`semilla-${n++}`, e, auth))).toEqual(reference);
    }
  });

  it('con el token: crea la página, guarda la config y la ruta pública la sirve', async () => {
    const slug = `semilla-${n++}`;
    const e = devEnv(TOKEN);
    const body = JSON.stringify({
      ...validConfig('Sembrada'),
      page: { ...validConfig('Sembrada').page, slug },
    });
    const first = await seed(slug, e, `Bearer ${TOKEN}`, body);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true, schemaVersion: 1, revision: 1, created: true });
    expect(await (await seed(slug, e, `Bearer ${TOKEN}`, body)).json()).toMatchObject({
      revision: 2,
      created: false,
    });
    const pub = await createApp().request(`https://myzum.test/api/p/${slug}`, {}, e);
    expect(pub.status).toBe(200);
    expect(((await pub.json()) as { page: { title: { es: string } } }).page.title.es).toBe(
      'Sembrada',
    );
  });

  it('una config inválida da 400 sin guardar nada', async () => {
    const res = await seed(`semilla-${n++}`, devEnv(TOKEN), `Bearer ${TOKEN}`, '{"version":2}');
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ ok: false, error: 'unsupported_version' });
  });

  it('el Worker de producción no tiene la ruta', async () => {
    const res = await createApp().request(
      'https://myzum.test/__dev/seed/x',
      { method: 'POST', headers: { authorization: `Bearer ${TOKEN}` }, body: '{}' },
      devEnv(TOKEN),
    );
    expect(res.status).toBe(404);
  });
});
