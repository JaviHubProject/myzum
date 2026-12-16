import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { ensurePack, isAllowedDownloadUrl, PackError } from '../src/lib/fetch-pack.ts';
import type { Pack } from '../src/lib/lock.ts';

const CONTENT = Buffer.from('zip de prueba');
const SHA = createHash('sha256').update(CONTENT).digest('hex');

const pack = (over: Partial<Pack> = {}): Pack => ({
  id: 'test-pack',
  name: 'Test',
  version: '1.0',
  author: 'Kenney',
  license: 'CC0-1.0',
  sourcePage: 'https://example.org/pack',
  file: 'test.zip',
  url: null,
  sha256: SHA,
  modelsDir: 'Models/',
  ...over,
});

const fakeFetch =
  (body: Buffer, status = 200): typeof fetch =>
  async () =>
    new Response(new Uint8Array(body), { status });

let dir: string;
let vendorDir: string;
let cacheDir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'myzum-assets-'));
  vendorDir = join(dir, 'vendor');
  cacheDir = join(dir, 'cache');
});

describe('ensurePack', () => {
  it('usa el zip de vendor/ si existe y su hash coincide, sin descargar', async () => {
    await mkdir(vendorDir);
    writeFileSync(join(vendorDir, 'test.zip'), CONTENT);
    const neverFetch: typeof fetch = async () => {
      throw new Error('no debería descargar');
    };
    const res = await ensurePack(pack({ url: 'https://example.org/x.zip' }), {
      vendorDir,
      cacheDir,
      fetchImpl: neverFetch,
    });
    expect(res.status).toBe('vendor');
  });

  it('falla si el zip de vendor/ no coincide, y no lo sobrescribe', async () => {
    await mkdir(vendorDir);
    writeFileSync(join(vendorDir, 'test.zip'), 'manipulado');
    await expect(ensurePack(pack(), { vendorDir, cacheDir })).rejects.toThrow(/no coincide/);
    expect(readFileSync(join(vendorDir, 'test.zip'), 'utf8')).toBe('manipulado');
  });

  it('sin zip ni URL, explica cómo obtenerlo', async () => {
    await expect(ensurePack(pack(), { vendorDir, cacheDir })).rejects.toThrow(
      /sourcePage|example\.org\/pack/,
    );
  });

  it('descarga, verifica y mueve a vendor/ cuando falta', async () => {
    const res = await ensurePack(pack({ url: 'https://github.com/x/test.zip' }), {
      vendorDir,
      cacheDir,
      fetchImpl: fakeFetch(CONTENT),
    });
    expect(res.status).toBe('downloaded');
    expect(readFileSync(join(vendorDir, 'test.zip'))).toEqual(CONTENT);
  });

  it('descarta una descarga con hash distinto y no deja nada en vendor/', async () => {
    await expect(
      ensurePack(pack({ url: 'https://github.com/x/test.zip' }), {
        vendorDir,
        cacheDir,
        fetchImpl: fakeFetch(Buffer.from('otro contenido')),
      }),
    ).rejects.toBeInstanceOf(PackError);
    expect(existsSync(join(vendorDir, 'test.zip'))).toBe(false);
    expect(existsSync(join(cacheDir, 'test.zip.part'))).toBe(false);
  });

  it('usa el mirror si se configura y rechaza URLs que no son https', async () => {
    await expect(
      ensurePack(pack(), { vendorDir, cacheDir, mirror: 'http://inseguro.example' }),
    ).rejects.toThrow(/https/);
    let asked = '';
    await ensurePack(pack(), {
      vendorDir,
      cacheDir,
      mirror: 'https://github.com/JaviHubProject/myzum-assets/releases/download/v1/',
      fetchImpl: async (url) => {
        asked = String(url);
        return new Response(new Uint8Array(CONTENT));
      },
    });
    expect(asked).toBe(
      'https://github.com/JaviHubProject/myzum-assets/releases/download/v1/test.zip',
    );
  });

  it('propaga errores HTTP', async () => {
    await expect(
      ensurePack(pack({ url: 'https://github.com/x/test.zip' }), {
        vendorDir,
        cacheDir,
        fetchImpl: fakeFetch(Buffer.alloc(0), 404),
      }),
    ).rejects.toThrow(/HTTP 404/);
  });

  it('rechaza hosts fuera de la lista permitida, también tras una redirección', async () => {
    await expect(
      ensurePack(pack({ url: 'https://evil.example/test.zip' }), { vendorDir, cacheDir }),
    ).rejects.toThrow(/solo se descarga/);
    const redirected: typeof fetch = async () => {
      const res = new Response(new Uint8Array(CONTENT));
      Object.defineProperty(res, 'url', { value: 'https://evil.example/test.zip' });
      return res;
    };
    await expect(
      ensurePack(pack({ url: 'https://github.com/x/test.zip' }), {
        vendorDir,
        cacheDir,
        fetchImpl: redirected,
      }),
    ).rejects.toThrow(/redirección/);
  });
});

describe('isAllowedDownloadUrl', () => {
  it.each([
    ['https://kenney.nl/media/a.zip', true],
    ['https://objects.githubusercontent.com/a.zip', true],
    ['https://github.com.evil.example/a.zip', false],
    ['https://evilgithub.com/a.zip', false],
    ['http://github.com/a.zip', false],
    ['https://user:pw@github.com/a.zip', false],
    ['https://github.com:8443/a.zip', false],
    ['no es una url', false],
  ])('%s → %s', (url, ok) => {
    expect(isAllowedDownloadUrl(url)).toBe(ok);
  });
});
