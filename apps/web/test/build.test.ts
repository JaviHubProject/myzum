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
const html = () => text(/^index\.html$/)[0]!.bytes.toString();
/** Lo que se descarga sin entrar en una oficina: el HTML, lo que enlaza y la fuente. */
const isFirst = (name: string) =>
  name === 'index.html' || name.endsWith('.woff2') || html().includes(name);
/** El lector de PDF del editor. */
const isPdf = (name: string) => /^assets\/app\/pdf-[\w-]+\.js$/.test(name);
const weight = (list: typeof files) =>
  list.reduce((n, f) => n + (f.name.endsWith('.woff2') ? f.bytes : gzipSync(f.bytes)).length, 0);

/** `i.test` no es un dominio: es el final de una expresión regular, `/…//i.test(x)`. */
const MENTIONS = ['www.w3.org', 'i.test', 'json-schema.org'];

/** Nombres que el lector de PDF compara con los de un archivo: no pide nada a ninguno (ADR 0036). */
const PDF_MENTIONS = ['example.com', 'foo.bar', 'www.xfa.org', 'ns.adobe.com'];

describe('web compilada', () => {
  it('fuera de /assets/ solo están el HTML y _headers', () => {
    const outside = files.map((f) => f.name).filter((n) => !n.startsWith('assets/'));
    expect(outside.sort()).toEqual(['_headers', 'index.html']);
  });

  it.each(['wrangler.jsonc', 'wrangler.site.jsonc'])(
    '%s solo sirve sin pasar por el Worker lo que hay en /assets/',
    (config) => {
      // Si el HTML saliera directo, saldría sin CSP y sin la lista blanca de Host (ADR 0025).
      const jsonc = readFileSync(join(DIST, '../../worker', config), 'utf8');
      const json = jsonc.replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1');
      expect((JSON.parse(json) as { assets: unknown }).assets).toEqual({
        directory: '../web/dist',
        binding: 'ASSETS',
        html_handling: 'none',
        not_found_handling: 'none',
        run_worker_first: ['/*', '!/assets/*'],
      });
    },
  );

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
    expect(html()).not.toMatch(/<style|\sstyle=|\son[a-z]+=|javascript:/i);
    // Un solo script, vacío y propio: se exige la etiqueta exacta en vez de buscar las malas.
    const [, script, ...more] = html().toLowerCase().split('<script');
    expect(script).toMatch(/^ type="module" crossorigin src="\/assets\/app\/[^"]+"><\/script>/);
    expect(more).toEqual([]);
  });

  it('publica la licencia de la fuente junto a ella (OFL-1.1)', () => {
    expect(text(/^assets\/fonts\/OFL\.txt$/)[0]!.bytes.toString()).toContain('Outfit Project');
  });

  it('no usa sumideros de HTML, ni eval, ni pide nada a otro dominio', () => {
    const code = text(/\.(?:js|css|html)$/);
    expect(code.length).toBeGreaterThanOrEqual(4);
    for (const { name, bytes } of code) {
      const s = bytes.toString();
      expect(s, name).not.toMatch(
        /innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(/,
      );
      // El lector de PDF las reconoce dentro de un archivo; la CSP no deja cargar ninguna.
      if (!isPdf(name)) expect(s, name).not.toMatch(/data:(?:application|font)\//);
      // Three.js usa el espacio de nombres del W3C para crear elementos, y zod (solo al cargar una
      // copia en el editor), el nombre de JSON Schema: no piden nada.
      const hosts = [...s.matchAll(/(?:https?:)?\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})/gi)];
      const known = isFirst(name) ? [] : isPdf(name) ? [...MENTIONS, ...PDF_MENTIONS] : MENTIONS;
      expect(
        [...new Set(hosts.map((m) => m[1]))].filter((h) => !known.includes(h!)),
        name,
      ).toEqual([]);
    }
  });

  it('Three.js no se descarga hasta entrar en una oficina (ADR 0024)', () => {
    const has3d = (f: (typeof files)[number]) => f.bytes.includes('WebGLRenderer');
    const js = text(/\.js$/);
    expect(js.filter(has3d).map((f) => isFirst(f.name))).toEqual([false]);
    expect(html()).not.toContain('modulepreload');
  });

  it('respeta los topes del plan de M4a', () => {
    const first = weight(files.filter((f) => isFirst(f.name)));
    expect(first).toBeGreaterThan(10_000);
    expect(first).toBeLessThan(70_000);
    const later = text(/^assets\/app\/.*\.js$/).filter((f) => !isFirst(f.name));
    // Quien visita no paga el editor (ADR 0041): cada uno tiene su tope.
    const editing = later.filter((f) => f.name.includes('/editor-'));
    expect(editing).toHaveLength(1);
    expect(weight(editing)).toBeLessThan(30_000);
    // El catálogo de muebles, solo al abrir una sala (ADR 0047).
    const catalogue = later.filter((f) => f.name.includes('/furnish-'));
    expect(catalogue).toHaveLength(1);
    expect(weight(catalogue)).toBeLessThan(10_000);
    // La pantalla de tu IA, solo al abrirla (ADR 0051).
    const helping = later.filter((f) => f.name.includes('/ai-'));
    expect(helping).toHaveLength(1);
    expect(weight(helping)).toBeLessThan(6_000);
    // El validador solo lo pide el editor: ningún otro trozo lo nombra.
    const checking = later.filter((f) => /^assets\/app\/src-[\w-]+\.js$/.test(f.name));
    expect(checking).toHaveLength(1);
    expect(weight(checking)).toBeLessThan(32_000);
    const visiting = later.filter(
      (f) => ![...editing, ...catalogue, ...helping, ...checking].includes(f) && !isPdf(f.name),
    );
    for (const f of visiting) expect(f.bytes.toString(), f.name).not.toContain('/src-');
    expect(weight(visiting)).toBeLessThan(220_000);
    // Solo se descarga al elegir un PDF en el editor.
    const reader = later.filter((f) => isPdf(f.name));
    expect(reader).toHaveLength(1);
    expect(weight(reader)).toBeLessThan(550_000);
    // Los modelos solo están si se han compilado (`pnpm assets:build`): en la CI, no.
    // Cada uno por separado: nadie se los descarga todos.
    for (const { name, bytes } of text(/^assets\/kenney\/.*\.glb$/)) {
      const most = name.endsWith('catalogue.glb') ? 400_000 : 200_000;
      expect(bytes.length, name).toBeLessThan(name.includes('/characters/') ? 110_000 : most);
    }
  });
});
