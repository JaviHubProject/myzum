import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

/** La web compilada por `pnpm build:web` (lo hace `pnpm test`): lo mismo que se serviría. */
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const files = readdirSync(DIST, { recursive: true, encoding: 'utf8' })
  .map((f) => join(DIST, f))
  .filter((f) => statSync(f).isFile())
  .map((f) => ({ name: relative(DIST, f), bytes: readFileSync(f) }));
const text = (ext: RegExp) => files.filter((f) => ext.test(f.name));

describe('web compilada', () => {
  it('fuera de /assets/ solo están el HTML y _headers', () => {
    const outside = files.map((f) => f.name).filter((n) => !n.startsWith('assets/'));
    expect(outside.sort()).toEqual(['_headers', 'index.html']);
  });

  it('Cloudflare solo sirve sin pasar por el Worker lo que hay en /assets/', () => {
    // Si el HTML saliera directo, saldría sin CSP y sin la lista blanca de Host (ADR 0025).
    const jsonc = readFileSync(join(DIST, '../../worker/wrangler.jsonc'), 'utf8');
    const json = jsonc.replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1');
    expect((JSON.parse(json) as { assets: unknown }).assets).toEqual({
      directory: '../web/dist',
      binding: 'ASSETS',
      html_handling: 'none',
      not_found_handling: 'none',
      run_worker_first: ['/*', '!/assets/*'],
    });
  });

  it('/assets/ lleva sus propias cabeceras y nunca una caché eterna', () => {
    const headers = text(/^_headers$/)[0]!.bytes.toString();
    const [, block = ''] = /^\/assets\/\*\n((?: {2}.+\n)+)/m.exec(headers) ?? [];
    expect(block.trim().split(/\n */)).toEqual([
      "Content-Security-Policy: default-src 'none'; frame-ancestors 'none'",
      'Cross-Origin-Resource-Policy: same-origin',
      'Referrer-Policy: no-referrer',
      'X-Content-Type-Options: nosniff',
      'X-Frame-Options: DENY',
    ]);
    // También se aplican a los 404: un año de caché dejaría rota la web tras un despliegue.
    expect(headers).not.toContain('immutable');
  });

  it('el HTML cumple la CSP: sin scripts, estilos ni manejadores en línea', () => {
    const html = text(/^index\.html$/)[0]!.bytes.toString();
    expect(html).not.toMatch(/<style|\sstyle=|\son[a-z]+=|javascript:/i);
    // Un solo script, vacío y propio: se exige la etiqueta exacta en vez de buscar las malas.
    const [, script, ...more] = html.toLowerCase().split('<script');
    expect(script).toMatch(/^ type="module" crossorigin src="\/assets\/app\/[^"]+"><\/script>/);
    expect(more).toEqual([]);
  });

  it('publica la licencia de la fuente junto a ella (OFL-1.1)', () => {
    expect(text(/^assets\/fonts\/OFL\.txt$/)[0]!.bytes.toString()).toContain('Outfit Project');
  });

  it('no usa sumideros de HTML, ni eval, ni pide nada a otro dominio', () => {
    const code = text(/\.(?:js|css|html)$/);
    expect(code.length).toBeGreaterThanOrEqual(3);
    for (const { name, bytes } of code) {
      const s = bytes.toString();
      expect(s, name).not.toMatch(
        /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(/,
      );
      expect(s, name).not.toMatch(/(?:https?:)?\/\/[a-z0-9-]+\.[a-z]{2,}/i);
      expect(s, name).not.toMatch(/data:(?:application|font|image)\//);
    }
  });

  it('sin 3D, la primera descarga cabe en 70 kB (tope del plan de M4a)', () => {
    const total = files
      .filter((f) => f.name !== '_headers' && !f.name.startsWith('assets/kenney/'))
      .reduce((n, f) => n + (/\.woff2$/.test(f.name) ? f.bytes : gzipSync(f.bytes)).length, 0);
    expect(total).toBeGreaterThan(10_000);
    expect(total).toBeLessThan(70_000);
  });
});
