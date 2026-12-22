import { request } from 'node:http';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import type { Browser, BrowserContextOptions, Page } from 'playwright-core';
import { afterAll, afterEach, beforeAll, describe, expect, inject, it } from 'vitest';
import { ORIGIN } from './server.ts';

const DEMO = `${ORIGIN}/p/ada-demo`;

let browser: Browser;
const open: { page: Page; problems: string[] }[] = [];

/** Página nueva que apunta todo lo que no debería pasar. */
async function visit(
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

const text = (page: Page, selector: string) => page.locator(selector).first().innerText();

describe('visita', () => {
  it('empieza en la ciudad, con una torre por proyecto público', async () => {
    const page = await visit(DEMO);
    await page.waitForSelector('.city.ready');
    expect(await page.title()).toBe('Los proyectos de Ada');
    expect(await page.locator('.city .tag').count()).toBe(6);
    expect(await page.content()).not.toContain('Proyecto en pausa'); // el oculto
  });

  it('entra en una torre y vuelve', async () => {
    const page = await visit(DEMO);
    await page.waitForSelector('.city.ready');
    await page.click('.enter');
    // La CSP deja pasar el descompresor en WebAssembly y las texturas incrustadas (ADR 0010).
    await page.waitForSelector('.office.ready');
    expect(await page.locator('.office canvas').count()).toBe(1);
    expect(await text(page, '.panel h1')).toBe('Tienda Ficticia');
    expect(await text(page, '.panel')).toContain('Ramón, CI/CD');
    await page.click('.back');
    await page.waitForSelector('.city.ready');
    expect(new URL(page.url()).hash).toBe('');
  });

  it('desde las tarjetas se abre la misma oficina', async () => {
    const page = await visit(DEMO);
    await page.click('.top >> text=Tarjetas');
    await page.locator('.card.front').focus();
    await page.keyboard.press('Enter');
    await page.waitForSelector('.office.ready');
  });

  it('sin modelos no se queda en blanco: lo dice y ofrece el texto', async () => {
    const page = await visit(DEMO, {}, '');
    await page.waitForSelector('.city.ready');
    await page.click('.enter');
    await page.click('.status button');
    await page.waitForSelector('.project');
  });

  it('las tarjetas y el texto cuentan los mismos proyectos, y se recuerda la vista', async () => {
    const page = await visit(DEMO);
    await page.click('.top >> text=Tarjetas');
    const names = await page.locator('.card-name').allInnerTexts();
    expect(names).toHaveLength(6);
    await page.click('.top >> text=Texto');
    expect(await page.locator('.project h2').allInnerTexts()).toEqual(names);
    await page.goto(DEMO);
    await page.waitForSelector('.project');
    expect(await page.locator('canvas').count()).toBe(0);
  });

  it('se puede recorrer solo con el teclado', async () => {
    const page = await visit(DEMO);
    await page.click('.top >> text=Tarjetas');
    await page.locator('.card.front').focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.activeElement?.matches('.card.front'));
    await page.keyboard.press('Enter');
    await page.waitForSelector('.panel');
    expect(await text(page, '.panel h1')).toBe('Notas');
    await page.goBack();
    await page.waitForSelector('.card.front');
  });

  it('los enlaces del dueño salen fuera, en las cuatro vistas', async () => {
    const page = await visit(DEMO);
    await page.waitForSelector('.city.ready');
    const links = () =>
      page
        .locator('.links a')
        .evaluateAll((all) => all.map((a) => [a.textContent, a.getAttribute('rel')].join('|')));
    const rel = 'noopener noreferrer';
    const own = [`GitHub|${rel}`, `LinkedIn|${rel}`];
    expect(await links()).toEqual([
      ...own,
      `Código (github.com)|${rel}`,
      `Ver la web (tienda.example)|${rel}`,
    ]);
    await page.click('.links >> text=GitHub', { trial: true }); // nada lo tapa
    await page.click('.top >> text=Tarjetas');
    expect(await links()).toEqual(own);
  });

  it('solo ofrece el modo asignado y los más cerrados', async () => {
    const page = await visit(`${DEMO}?mode=full`);
    await page.waitForSelector('.visit button');
    expect(await page.locator('.visit button').allInnerTexts()).toEqual(['Seguro', 'Simulación']);
  });

  it('en simulación la oficina reacciona, y siempre avisa de que es inventado', async () => {
    const page = await visit(DEMO);
    await page.waitForSelector('.city.ready');
    await page.click('.enter');
    await page.waitForSelector('.office.ready');
    expect(await page.locator('.sim').isVisible()).toBe(false);
    await page.click('.visit >> text=Simulación');
    expect(await text(page, '.sim .badge')).toBe('Inventada');
    await page.click('.actions >> text=Lanzar una alerta');
    await page.waitForSelector('.feed >> text=Alerta de seguridad');
    expect(await text(page, '.panel .state')).toBe('Con problemas');
    await page.waitForSelector('.bubble >> text=Dependencia vulnerable');
    // Al salir de la simulación no queda nada.
    await page.click('.visit >> text=Seguro');
    expect(await page.locator('.sim').isVisible()).toBe(false);
    expect(await page.locator('.panel .state').innerText()).toBe('');
  });

  it('lo inventado se dice siempre, también en un móvil apaisado y sin selector de modo', async () => {
    const page = await visit(DEMO, { viewport: { width: 667, height: 375 } });
    await page.waitForSelector('.city.ready');
    expect(await page.locator('.note').isVisible()).toBe(false);
    // El dueño ha elegido que su página se vea siempre en simulación.
    await page.route('**/api/p/*', async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as { page: { defaultMode: string } };
      body.page.defaultMode = 'sim';
      await route.fulfill({ response, json: { ...body, mode: 'sim' } });
    });
    await page.reload();
    await page.waitForSelector('.city.ready');
    expect(await page.locator('.visit .seg').count()).toBe(0);
    expect(await text(page, '.note')).toContain('inventada');
    expect(await page.locator('.note').isVisible()).toBe(true);
    await page.click('.enter');
    await page.waitForSelector('.office.ready');
    expect(await page.locator('.note').isVisible()).toBe(true);
  });

  it('la portada ofrece entrar con GitHub y explica por qué no se ha podido', async () => {
    const page = await visit(`${ORIGIN}/?entrar=invitacion`);
    await page.waitForSelector('.home');
    expect(await text(page, '.home-status')).toContain('invitación');
    expect(new URL(page.url()).search).toBe('');
    expect(await page.locator('.home .main').getAttribute('href')).toBe('/auth/login');
    // Sin seguir el enlace, que saldría a GitHub: se mira a dónde lleva.
    const res = await fetch(`${ORIGIN}/auth/login`, { redirect: 'manual' });
    expect(res.headers.get('location')).toMatch(
      /^https:\/\/github\.com\/login\/oauth\/authorize\?/,
    );
    await page.click('.lang');
    expect(await text(page, '.home-status')).toContain('by invitation');
  });

  it('el CV se abre desde la ciudad y desde las tarjetas, y se cierra con el teclado', async () => {
    const page = await visit(DEMO);
    await page.waitForSelector('.city.ready');
    for (const view of ['Ciudad', 'Tarjetas']) {
      await page.click(`.top .seg >> text=${view}`);
      await page.click('.cv-open');
      expect(await text(page, 'dialog[open]')).toContain('Empresa Ficticia');
      await page.keyboard.press('Escape');
      expect(await page.locator('dialog[open]').count()).toBe(0);
      // Y con el ratón: el botón tiene que recibir el clic.
      await page.click('.cv-open');
      await page.click('.cv-close');
      expect(await page.locator('dialog[open]').count()).toBe(0);
    }
    // Una sola hoja a la vez, aunque el CV tenga varias páginas.
    expect(await page.locator('.holo').count()).toBe(3);
    expect(await page.locator('.holo:visible').count()).toBe(1);
    await page.click('.top .seg >> text=Texto');
    expect(await text(page, '.page .cv')).toContain('oct 2022 – hoy');
    // Con el CV por medio, la columna fija no pisa los proyectos al desplazarse.
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const fixed = await page.locator('.intro').boundingBox();
    for (const card of await page.locator('.project').all()) {
      const box = await card.boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual((fixed?.x ?? 0) + (fixed?.width ?? 0));
    }
  });

  it('una página que no existe lo dice', async () => {
    const page = await visit(`${ORIGIN}/p/no-existe`);
    await page.waitForSelector('main.notice');
    expect(await text(page, 'main.notice')).toContain('Aquí no hay ninguna página');
  });

  it.each([
    ['móvil', 360, 740],
    ['móvil apaisado', 667, 375],
    ['tableta', 820, 1100],
  ])('en %s nada se sale de la pantalla y todo se puede pulsar', async (_name, width, height) => {
    const page = await visit(DEMO, { viewport: { width, height }, hasTouch: true });
    for (const view of ['Tarjetas', 'Texto', 'Ciudad']) {
      await page.click(`.top >> text=${view}`);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(wide, view).toBeLessThanOrEqual(width);
    }
    await page.waitForSelector('.city.ready');
    await page.click('.enter');
    await page.click('.back'); // falla si algo lo tapa
  });

  it('el navegador bloquea de verdad un sumidero de HTML', async () => {
    const page = await visit(DEMO);
    const blocked = await page.evaluate(() => {
      try {
        // Por reflexión: ESLint prohíbe escribirlo, y es justo lo que se comprueba.
        return !Reflect.set(document.body, 'innerHTML', '<b>x</b>');
      } catch {
        return true;
      }
    });
    expect(blocked).toBe(true);
    // Esta violación es la que se busca: se retira de la lista de problemas.
    const [mine] = open;
    await expect.poll(() => mine?.problems.length).toBe(1);
    expect(mine?.problems.pop()).toMatch(/^CSP: require-trusted-types-for/);
  });
});

describe('enrutado real (ADR 0025)', () => {
  /** Petición sin normalizar la ruta, que es lo que haría alguien buscando un hueco. */
  const raw = (path: string, host = 'localhost:8787') =>
    new Promise<{ status: number; csp: string; type: string }>((done, fail) => {
      request({ host: 'localhost', port: 8787, path, headers: { host } }, (res) => {
        res.resume();
        done({
          status: res.statusCode ?? 0,
          csp: String(res.headers['content-security-policy'] ?? ''),
          type: String(res.headers['content-type'] ?? ''),
        });
      })
        .on('error', fail)
        .end();
    });

  it.each([
    '/index.html',
    '//index.html',
    '/_headers',
    '/assets/..%2findex.html',
    '/assets/%2e%2e/index.html',
    '/%61ssets/../index.html',
  ])('%s no sirve el HTML por la puerta de atrás', async (path) => {
    const { status, csp, type } = await raw(path);
    expect(status).toBe(404);
    expect(type).not.toContain('text/html');
    expect(csp).toMatch(/default-src '(?:self|none)'/);
  });

  it('el HTML lleva la CSP completa y otro Host no lo recibe', async () => {
    const page = await raw('/p/ada-demo');
    expect(page).toMatchObject({ status: 200, type: 'text/html; charset=utf-8' });
    expect(page.csp).toContain("trusted-types 'none'");
    expect((await raw('/p/ada-demo', 'evil.test')).status).toBe(421);
  });
});
