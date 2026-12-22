import { describe, expect, it } from 'vitest';
import { createSite } from '../src/site.ts';
import type { SiteEnv } from '../src/site.ts';

const PAGE = '{"mode":"safe","projects":[]}';
const asked: string[] = [];
const ASSETS = {
  fetch: async (url: URL) => {
    asked.push(url.pathname);
    if (url.pathname === '/index.html') return new Response('genérico');
    if (url.pathname === '/pages/ada-demo.html') return new Response('de Ada');
    if (url.pathname === '/pages/ada-demo.json') {
      return new Response(PAGE, { headers: { 'X-Extra': '1', 'Cache-Control': 'public' } });
    }
    if (/^\/pages\/ada-demo\.cv(?:\.pdf|-[12]\.png)$/.test(url.pathname)) {
      return new Response('archivo', { headers: { 'Content-Type': 'text/html' } });
    }
    return new Response('', { status: 404 });
  },
} as unknown as Fetcher;
const env: SiteEnv = {
  ALLOWED_HOSTS: 'yo.test',
  HSTS_HOST: 'yo.test',
  HOME_SLUG: 'ada-demo',
  ASSETS,
};
const get = (path: string, over: Partial<SiteEnv> = {}, init: RequestInit = {}) =>
  createSite().request(`https://yo.test${path}`, init, { ...env, ...over });

describe('sitio personal (ADR 0027)', () => {
  it('sirve la página publicada con las cabeceras de siempre', async () => {
    const res = await get('/api/p/ada-demo');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(PAGE);
    expect(res.headers.get('Content-Type')).toBe('application/json');
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=60');
    expect(res.headers.get('X-Extra')).toBeNull();
    expect(res.headers.get('Strict-Transport-Security')).toBe('max-age=31536000');
    expect(res.headers.get('Content-Security-Policy')).toContain("trusted-types 'none'");
  });

  it('cada página lleva su propio HTML y las demás, el genérico', async () => {
    expect(await (await get('/p/ada-demo')).text()).toBe('de Ada');
    for (const slug of ['otra', '..%2Fpages%2Fada-demo', 'ADA-DEMO']) {
      const res = await get(`/p/${slug}`);
      expect([res.status, await res.text()], slug).toEqual([200, 'genérico']);
    }
  });

  it('los archivos de páginas no se pueden pedir directamente', async () => {
    for (const path of ['/pages/ada-demo.json', '/pages/ada-demo.html']) {
      expect((await get(path)).status, path).toBe(404);
    }
  });

  it('el CV se descarga como PDF y sus páginas salen como imagen, digan lo que digan', async () => {
    const pdf = await get('/cv/ada-demo/cv.pdf');
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get('Content-Type')).toBe('application/pdf');
    expect(pdf.headers.get('Content-Disposition')).toBe('attachment; filename="cv-ada-demo.pdf"');
    expect(pdf.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const page = await get('/cv/ada-demo/2.png');
    expect([page.status, page.headers.get('Content-Type')]).toEqual([200, 'image/png']);
    for (const path of [
      '/cv/ada-demo/3.png',
      '/cv/ada-demo/9.png',
      '/cv/ada-demo/1.svg',
      '/cv/ada-demo/otro.pdf',
      '/cv/ada-demo/..%2Fada-demo.json',
      '/cv/..%2F..%2Findex.html/cv.pdf',
      '/cv/otra/cv.pdf',
      '/cv/ada-demo',
      '/pages/ada-demo.cv.pdf',
    ]) {
      expect((await get(path)).status, path).toBe(404);
    }
  });

  it('/ lleva a tu página; sin configurar, no existe', async () => {
    const res = await get('/');
    expect([res.status, res.headers.get('Location')]).toEqual([302, '/p/ada-demo']);
    for (const HOME_SLUG of ['', '//evil.test', '../x', 'admin']) {
      expect((await get('/', { HOME_SLUG })).status, HOME_SLUG).toBe(404);
    }
  });

  it('el slug nunca sale de la carpeta de páginas', async () => {
    asked.length = 0;
    for (const slug of [
      '..%2Findex',
      '%2e%2e%2fapp',
      'a.json',
      'ADA-DEMO',
      'admin',
      'x'.repeat(99),
    ]) {
      const res = await get(`/api/p/${slug}`);
      expect(res.status, slug).toBe(404);
      expect(await res.text()).toBe('{"error":"not_found"}');
    }
    expect(asked).toEqual([]);
    expect((await get('/api/p/no-existe')).status).toBe(404);
  });

  it('no hay forma de escribir nada', async () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      for (const path of ['/', '/p/ada-demo', '/api/p/ada-demo', '/__dev/seed/ada-demo']) {
        expect((await get(path, {}, { method })).status, `${method} ${path}`).toBe(404);
      }
    }
  });

  it('sin desplegar del todo, cerrado: ningún host vale', async () => {
    expect((await get('/', { ALLOWED_HOSTS: '' })).status).toBe(421);
  });
});
