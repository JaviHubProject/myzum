import { join } from 'node:path';
import { chromium } from 'playwright-core';
import type { Browser, BrowserContextOptions, Page } from 'playwright-core';
import { afterAll, afterEach, beforeAll, expect, inject } from 'vitest';
import { ORIGIN } from './server.ts';

let browser: Browser;
export const open: { page: Page; problems: string[] }[] = [];

/** Página nueva que apunta todo lo que no debería pasar. */
export async function visit(
  url: string,
  options: BrowserContextOptions = {},
  models = inject('models'),
): Promise<Page> {
  const context = await browser.newContext({
    locale: 'es-ES',
    viewport: { width: 1100, height: 700 },
    // Sin animaciones: los tests no dependen del ritmo de la máquina.
    reducedMotion: 'reduce',
    ...options,
  });
  const page = await context.newPage();
  const problems: string[] = [];
  open.push({ page, problems });
  page.on('pageerror', (e) => problems.push(`error: ${e.message}`));
  page.on('request', (r) => {
    if (!/^(?:blob|data):/.test(r.url()) && new URL(r.url()).origin !== ORIGIN) {
      problems.push(`petición a otro dominio: ${r.url()}`);
    }
  });
  await page.exposeFunction('reportCsp', (what: string) => problems.push(`CSP: ${what}`));
  await page.addInitScript(() => {
    addEventListener('securitypolicyviolation', (e) => {
      const report = Reflect.get(window, 'reportCsp') as (what: string) => void;
      report(`${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  // Siempre los modelos de prueba, estén o no los de Kenney: la CI y tu equipo prueban lo mismo.
  await page.route('**/assets/kenney/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/assets/kenney/', '');
    return models ? route.fulfill({ path: join(models, path) }) : route.abort();
  });
  await page.goto(url);
  return page;
}

beforeAll(async () => {
  const path = process.env['CHROME_PATH'];
  browser = await chromium.launch({
    ...(path ? { executablePath: path } : { channel: 'chrome' }),
    args: [
      // Como root (contenedores) Chrome no arranca con su sandbox; en la CI sí lo usa.
      ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
    ],
  });
});
afterAll(() => browser?.close());
afterEach(async () => {
  const seen = open.splice(0);
  await Promise.all(seen.map((s) => s.page.context().close()));
  // En TODOS los tests: ni una violación de la CSP, ni un error, ni una petición fuera.
  expect(seen.flatMap((s) => s.problems)).toEqual([]);
});

export const text = (page: Page, selector: string) => page.locator(selector).first().innerText();
