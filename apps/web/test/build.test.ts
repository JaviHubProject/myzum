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
    const config = readFileSync(join(DIST, '../../worker/wrangler.jsonc'), 'utf8');
    expect(config).toContain('"run_worker_first": ["/*", "!/assets/*"]');
    expect(config).toContain('"html_handling": "none"');
    expect(config).toContain('"not_found_handling": "none"');
  });

  it('el HTML cumple la CSP: sin scripts, estilos ni manejadores en línea', () => {
    const html = text(/^index\.html$/)[0]!.bytes.toString();
    expect(html).not.toMatch(/<style|\sstyle=|\son[a-z]+=|javascript:/i);
    const scripts = html.match(/<script[^>]*>[^<]*/g) ?? [];
    expect(scripts).toHaveLength(1);
    expect(scripts[0]).toMatch(/src="\/assets\/app\/[^"]+">$/);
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
