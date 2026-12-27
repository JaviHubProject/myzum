import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publicPage } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { buildPage, hostFrom, publicText, withPreview } from '../src/pages.ts';

const DEMO = readFileSync(new URL('../../../examples/demo.myzum.yaml', import.meta.url), 'utf8');

describe('site:build', () => {
  it('publica lo mismo que daría el servidor, y nada más', () => {
    const built = buildPage(DEMO);
    if (!built.ok) throw new Error(built.issues.join());
    expect(publicPage.safeParse(built.page).success).toBe(true);
    expect(built.page.projects).toHaveLength(6);
    expect(built.hidden).toBe(1);
    const out = JSON.stringify(built.page);
    // Lo que está en el archivo y no debe salir del equipo.
    for (const secret of ['borrador', 'Proyecto en pausa', '123456', '654321', 'release.yml']) {
      expect(DEMO, secret).toContain(secret);
      expect(out, secret).not.toContain(secret);
    }
    for (const key of ['ownerLogin', 'sources', 'repoId', 'visibility', 'visitors', 'version']) {
      expect(out, key).not.toContain(`"${key}"`);
    }
  });

  it('un proyecto de repo privado no se publica si no se ha permitido a propósito', () => {
    const names = (yaml: string) => {
      const built = buildPage(yaml);
      if (!built.ok) throw new Error(built.issues.join());
      return { names: built.page.projects.map((p) => p.name), hidden: built.hidden };
    };
    expect(names(DEMO).names).toContain('Notas');
    const closed = names(DEMO.replace('privateOptIn: true', 'privateOptIn: false'));
    expect(closed.names).not.toContain('Notas');
    expect(closed.hidden).toBe(2);
  });

  it('la vista previa lleva el título y la descripción, escapados', () => {
    const built = buildPage(DEMO);
    if (!built.ok) throw new Error(built.issues.join());
    built.page.page.title.es = '"><script>alert(1)</script> $& \'x';
    const html = withPreview('<head><title>Cargando…</title></head>', built.page);
    expect(html.toLowerCase()).not.toContain('<script');
    expect(html).not.toContain('content="">');
    expect(html).toContain(
      'content="Ada Demo: &quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; $&amp; &#39;x"',
    );
    expect(html).toContain('content="Software pequeño y bien cuidado"');
    expect(() => withPreview('<head></head>', built.page)).toThrow('título');
  });

  it('antes de preguntar enseña todo el texto que se va a publicar', () => {
    const built = buildPage(DEMO);
    if (!built.ok) throw new Error(built.issues.join());
    const shown = publicText(built.page).join('\n');
    const texts = (value: unknown, key = ''): string[] =>
      typeof value === 'string'
        ? ['es', 'en', 'name', 'place', 'displayName', 'url', 'skills'].includes(key)
          ? [value]
          : []
        : typeof value === 'object' && value !== null
          ? Object.entries(value).flatMap(([k, v]) => texts(v, Array.isArray(value) ? key : k))
          : [];
    const { page, projects } = built.page;
    // Salas y agentes no: son nombres cortos y se ven en el archivo.
    const all = texts([
      page,
      projects.map(({ name, summary, links }) => ({ name, summary, links })),
    ]);
    expect(all.length).toBeGreaterThan(25);
    for (const text of all) expect(shown).toContain(text);
  });

  it('un archivo con errores no se publica, y dice dónde está el fallo', () => {
    const bad = buildPage(DEMO.replace("bgFrom: '#3b1a66'", "bgFrom: 'url(x)'"));
    expect(bad).toMatchObject({ ok: false });
    expect(!bad.ok && bad.issues.join()).toContain('page.theme.bgFrom');
  });
});

describe('site:deploy', () => {
  it('encuentra la dirección en lo que imprime Wrangler', () => {
    const log =
      'Uploaded myzum (3 sec)\nDeployed myzum triggers\n  https://myzum.ada.workers.dev\n';
    expect(hostFrom(log)).toBe('myzum.ada.workers.dev');
    expect(hostFrom('https://workers.dev https://evil.test/myzum.ada.workers.dev')).toBeNull();
    expect(hostFrom('')).toBeNull();
  });

  it('el bundle del sitio no lleva base de datos, escrituras ni nada de desarrollo', () => {
    const worker = fileURLToPath(new URL('../../../apps/worker/', import.meta.url));
    const out = mkdtempSync(join(tmpdir(), 'myzum-site-'));
    const wrangler = realpathSync(join(worker, 'node_modules/wrangler/bin/wrangler.js'));
    const args = ['deploy', '--dry-run', '--config', 'wrangler.site.jsonc', '--outdir', out];
    execFileSync(process.execPath, [wrangler, ...args], {
      cwd: worker,
      stdio: 'pipe',
      env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
    });
    const code = readdirSync(out)
      .filter((f) => /\.m?js$/.test(f))
      .map((f) => readFileSync(join(out, f), 'utf8'))
      .join('\n');
    rmSync(out, { recursive: true, force: true });
    expect(code).toContain('/pages/');
    for (const none of [
      'cloudflare:workers',
      '.prepare(',
      'idFromName',
      'DEV_SEED',
      '__dev',
      'SCENARIOS',
    ]) {
      expect(code, none).not.toContain(none);
    }
  }, 60_000);
});
