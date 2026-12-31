import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';
import { parsePageConfig } from '@myzum/shared';
import type { PageConfig as Draft } from '@myzum/shared';
import type { BrowserContextOptions } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../../tools/dev-seed/src/seed.ts';
import { open, text, visit } from './browser.ts';
import { ORIGIN } from './server.ts';

const DEMO = `${ORIGIN}/p/ada-demo`;
const EXAMPLE = fileURLToPath(new URL('../../../examples/demo.myzum.yaml', import.meta.url));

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
    expect(await page.locator('.visit button').allInnerTexts()).toEqual([
      'En calma',
      'Simulado',
      'Tengo un código',
    ]);
  });

  it('en simulación la oficina reacciona, y siempre avisa de que es inventado', async () => {
    const page = await visit(DEMO);
    await page.waitForSelector('.city.ready');
    await page.click('.enter');
    await page.waitForSelector('.office.ready');
    expect(await page.locator('.sim').isVisible()).toBe(false);
    await page.click('.visit >> text=Simulado');
    expect(await text(page, '.sim .badge')).toBe('Inventada');
    await page.click('.actions >> text=Lanzar una alerta');
    await page.waitForSelector('.feed >> text=Alerta de seguridad');
    expect(await text(page, '.panel .state')).toBe('Con problemas · simulado');
    await page.waitForSelector('.bubble >> text=Dependencia vulnerable');
    // Al salir de la simulación no queda nada.
    await page.click('.visit >> text=En calma');
    expect(await page.locator('.sim').isVisible()).toBe(false);
    expect(await page.locator('.panel .state').innerText()).toBe('');
  });

  it('el camino de un cambio real se ve en su sala y escrito, paso a paso (ADR 0048)', async () => {
    const at = Date.now() - 60_000;
    const told = { sha: 'a'.repeat(40), ref: 'feat/x', message: 'feat: algo nuevo', actor: 'ada' };
    const run = (workflow: string, status: string, stage: string) => ({
      ...{ mode: 'full', projectId: 'tienda', kind: 'ci.run', at, workflow, status, stage },
      ...told,
    });
    const events = [
      run('CI', 'in_progress', 'build'),
      run('CodeQL', 'success', 'scan'),
      run('Docs', 'failure', 'docs'),
      { ...run('CI', 'success', 'scan'), kind: 'ci.job', job: 'gitleaks' },
      { ...run('CI', 'in_progress', 'test'), kind: 'ci.job', job: 'pruebas' },
    ];
    const page = await visit(`${ORIGIN}/health`);
    await page.route('**/api/p/*/live', (route) =>
      route.fulfill({ json: { until: at + 1e9, crew: [], now: { mode: 'full', events } } }),
    );
    await page.goto(`${DEMO}#k=${'k'.repeat(43)}`);
    await page.waitForSelector('.city.ready');
    await page.click('.enter');
    await page.waitForSelector('.office.ready');
    expect(await text(page, '.flow > li > strong')).toBe('feat: algo nuevo');
    // Con trabajos, la sala la dice cada uno (ADR 0049).
    expect(await page.locator('.flow > li > .steps > li').allInnerTexts()).toEqual([
      expect.stringMatching(
        /^CI\s+en marcha\s+gitleaks\s+Integración continua · bien\s+pruebas\s+Integración continua · en marcha$/,
      ),
      expect.stringMatching(/^CodeQL\s+Integración continua · bien$/),
      expect.stringMatching(/^Docs\s+Integración continua · ha fallado$/),
    ]);
    expect(await text(page, '.sign.is-fail')).toContain('pruebas · Docs');
    expect(await text(page, '.panel .state')).toBe('Con problemas');
    // En calma no queda nada de lo real.
    await page.click('.visit >> text=En calma');
    expect(await page.locator('.flow-box').isVisible()).toBe(false);
    expect(await page.locator('.sign.is-fail').count()).toBe(0);
  });

  it('lo inventado se dice siempre, también en un móvil apaisado y elegido por su dueño', async () => {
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
    // Quien mira también puede ponerla en calma.
    expect(await page.locator('.visit .seg button[aria-pressed="true"]').innerText()).toBe(
      'Simulado',
    );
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

  it('al bajar por el CV nada asoma por encima de su barra, ni en el móvil', async () => {
    for (const viewport of [
      { width: 1200, height: 420 },
      { width: 390, height: 480 },
    ]) {
      const page = await visit(DEMO, { viewport });
      await page.waitForSelector('.cv-open');
      await page.click('.cv-open');
      const seen = await page.evaluate(() => {
        const [box, bar] = ['.cv-box', '.cv-bar'].map((q) => document.querySelector(q));
        if (!box || !bar) return null;
        box.scrollTop = 150;
        const r = box.getBoundingClientRect();
        const covered = [0.1, 0.3, 0.5, 0.9].every((x) =>
          bar.contains(document.elementFromPoint(r.left + r.width * x, r.top + 6)),
        );
        return { covered, down: box.scrollTop, wide: box.scrollWidth - box.clientWidth };
      });
      expect(seen).toEqual({ covered: true, down: 150, wide: 0 });
    }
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

  /** El editor con la página de ejemplo. La API de verdad se prueba en `apps/worker`. */
  async function editor(options: BrowserContextOptions = {}) {
    const demo = loadConfig(readFileSync(EXAMPLE, 'utf8'));
    if (!demo.ok) throw new Error('la página de ejemplo no vale');
    const saved: { body: Draft; revision: string | undefined }[] = [];
    const page = await visit(`${ORIGIN}/health`, options);
    await page.route('**/api/me', (route) =>
      route.fulfill({ json: { canSignIn: true, user: { login: 'ada', csrf: 'x', slug: 'ada' } } }),
    );
    let answer: { status: number; json: unknown } = { status: 200, json: { revision: 8 } };
    await page.route('**/api/my/page', (route) => {
      if (route.request().method() === 'GET') {
        const config = parsePageConfig(JSON.parse(demo.json)).data;
        return route.fulfill({ json: { revision: 7, config } });
      }
      saved.push({
        body: route.request().postDataJSON() as Draft,
        revision: route.request().headers()['if-match'],
      });
      return route.fulfill(answer);
    });
    await page.goto(`${ORIGIN}/editar`);
    await page.waitForSelector('.edit .scene canvas');
    return { page, saved, reply: (next: typeof answer) => (answer = next) };
  }

  it('el editor cambia un edificio y un personaje con clics, y guarda', async () => {
    const { page, saved } = await editor();
    expect(await page.locator('.edit-top .save').isDisabled()).toBe(true);
    await page.click('.buildings .open >> nth=0');
    // Se entra en la oficina, y cómo es por fuera queda al final.
    const tabs = page.locator('.edit-panel .tabs button');
    expect(await tabs.allInnerTexts()).toEqual(['Oficina', 'Datos', 'GitHub', 'Edificio']);
    expect(await text(page, '.fold summary')).toContain('Interfaz');
    await page.click('.tabs >> text=Edificio');
    await page.click('.pictures >> text=Piña');
    await page.click('.swatches >> nth=0 >> .swatch >> nth=3');
    await page.click('.tabs >> text=Oficina');
    await page.click('.fold summary >> nth=0');
    await page.click('.crew button >> nth=0');
    await page.fill('.person input >> nth=0', 'Grace');
    await page.click('.person .pictures >> text=Robot');
    await page.waitForSelector('.labels >> text=Grace');
    await page.click('.edit-top .save');
    await page.waitForSelector('.edit-status >> text=Todo guardado');
    const [sent] = saved;
    expect(sent?.revision).toBe('"7"');
    expect(sent?.body.projects[0]?.tower).toMatchObject({ shape: 'pineapple', color: '#7fc8b8' });
    expect(sent?.body.projects[0]?.agents?.[0]).toMatchObject({ name: 'Grace', look: 'robot' });
    // Lo que se ha guardado lo admite el esquema de verdad.
    expect(parsePageConfig(sent?.body).success).toBe(true);
    // El siguiente guardado sale sobre la versión nueva.
    await page.click('.back');
    await page.click('.tabs >> text=Ciudad');
    await page.click('.choices >> text=Animada');
    await page.keyboard.press('Control+s');
    await expect.poll(() => saved.length).toBe(2);
    expect(saved[1]?.revision).toBe('"8"');
    expect(saved[1]?.body.visitors.defaultMode).toBe('sim');
  });

  it('el editor coloca, mueve, gira y quita muebles, sin dejar cerrar el paso', async () => {
    const { page, saved } = await editor();
    await page.click('.buildings .open >> nth=0');
    await page.click('.tabs >> text=Oficina');
    await page.locator('.fold summary', { hasText: /^Backend/ }).click();
    await page.click('.fold[open] >> text=Colocar los muebles');
    const cell = (x: number, z: number) =>
      page.locator(`.cell[aria-label^="Columna ${x}, fila ${z}"]`).click();
    await page.locator('.piece', { hasText: /^Alfombra$/ }).click();
    await page.click('.edit-panel .row >> text=Quitar');
    expect(await page.locator('.piece', { hasText: /^Alfombra$/ }).count()).toBe(0);
    // Delante de una puerta no se puede.
    await page.click('.shelves >> text=Plantas');
    await page.locator('.choice', { hasText: /^Planta$/ }).click();
    await cell(1, 3);
    expect(await text(page, '.edit-panel .wrong')).toContain('cerraría el paso');
    // Se encuentra por su nombre, esté en la categoría que esté.
    await page.getByLabel('Buscar un mueble').fill('acuár');
    expect(await page.locator('.shelves ~ .choices .choice').count()).toBe(1);
    await page.click('.options >> text=Acuario');
    await cell(1, 5);
    await cell(3, 5);
    await page.click('.edit-panel .row >> text=Girar');
    await page.click('.edit-panel .row >> text=Girar');
    // Uno de los que van en el otro archivo de modelos: la oficina se sigue pudiendo dibujar.
    await page.getByLabel('Buscar un mueble').fill('reclinable');
    await page.click('.options >> text=Sillón reclinable');
    await cell(6, 1);
    await page.waitForTimeout(2500);
    expect(await text(page, '.edit-status')).not.toContain('no puede mostrar');
    await page.click('.edit-top .save');
    await page.waitForSelector('.edit-status >> text=Todo guardado');
    const sent = parsePageConfig(saved[0]?.body);
    const room = sent.data?.projects[0]?.rooms?.find((r) => r.kind === 'backend');
    expect(room?.items?.map((i) => i.kind)).toEqual([
      ...['desk', 'laptop', 'plant', 'aquarium', 'recliner'],
    ]);
    expect(room?.items?.at(-2)).toEqual({ kind: 'aquarium', x: 2, z: 4, rot: 2 });
  });

  it('el editor lleva al campo que falla, y deshacer vuelve atrás', async () => {
    const { page, reply } = await editor();
    await page.click('.tabs >> text=Ciudad');
    const before = await page.getByLabel('Dirección', { exact: true }).inputValue();
    await page.getByLabel('Dirección', { exact: true }).fill('X y');
    await page.click('.tabs >> text=Edificios');
    reply({
      status: 400,
      json: { error: 'invalid', issues: [{ path: 'page.slug', code: 'invalid_format' }] },
    });
    await page.click('.edit-top .save');
    await page.waitForSelector('.wrong >> text=No es válido');
    const focused = page.locator('.edit-panel :focus');
    expect(await focused.inputValue()).toBe('X y');
    expect(await focused.getAttribute('aria-invalid')).toBe('true');
    await page.click('.undo');
    expect(await page.getByLabel('Dirección', { exact: true }).inputValue()).toBe(before);
    expect(await page.locator('.edit-top .save').isDisabled()).toBe(true);
  });

  it('el editor se maneja con el teclado y sus campos tienen nombre', async () => {
    const { page } = await editor();
    await page.locator('.buildings .open').first().focus();
    await page.keyboard.press('Enter');
    // El foco va al título del panel nuevo: el lector de pantalla dice dónde estás.
    expect(await page.locator('.edit-panel h2').evaluate((h) => h === document.activeElement)).toBe(
      true,
    );
    for (const tab of ['Oficina', 'Datos']) {
      await page.click(`.tabs >> text=${tab}`);
      const nameless = await page.evaluate(
        () =>
          [
            ...document.querySelectorAll<HTMLInputElement>(
              '.edit-panel :is(input,select,textarea)',
            ),
          ].filter((x) => !x.labels?.length).length,
      );
      expect(nameless).toBe(0);
    }
  });

  it.each([
    ['móvil', 360, 740],
    ['móvil apaisado', 740, 360],
  ])('el editor cabe en un %s', async (_name, width, height) => {
    const { page } = await editor({ viewport: { width, height }, hasTouch: true });
    await page.tap('.buildings .open >> nth=0');
    await page.tap('.tabs >> text=Edificio');
    await page.tap('.pictures >> text=Vela');
    await page.tap('.edit-top .save', { trial: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });

  it('en tu equipo, publicar enseña antes todo lo que saldrá', async () => {
    const { page } = await editor();
    await page.route('**/api/me', (route) => {
      const user = { login: 'ada', csrf: 'x', slug: 'ada' };
      return route.fulfill({ json: { canSignIn: false, user, local: true, publish: true } });
    });
    const posted: (string | undefined)[] = [];
    await page.route('**/api/my/publish/offer', (route) =>
      route.fulfill({
        json: {
          id: 'abc',
          current: posted.length > 0,
          text: ['Ada Demo', 'ada@example.com'],
          contacts: true,
          pdf: 'blind',
        },
      }),
    );
    await page.route('**/api/my/publish', (route) => {
      if (route.request().method() === 'GET') return route.fulfill({ json: { state: 'idle' } });
      posted.push(route.request().headers()['if-match']);
      return route.fulfill({ status: 202, json: { state: 'working' } });
    });
    await page.reload();
    await page.click('.edit-top .publish');
    expect(await text(page, 'dialog[open]')).toContain('ada@example.com');
    expect(await text(page, 'dialog[open] .warn')).toContain('Lo verá cualquiera');
    expect(await text(page, 'dialog[open]')).toContain('no se le puede leer el texto');
    await page.click('dialog[open] >> text=Todavía no');
    expect(posted).toEqual([]);
    await page.click('.edit-top .publish');
    await page.click('dialog[open] >> text=Publicar en internet');
    await page.waitForSelector('.edit-status >> text=Ya se ve en tu web');
    expect(posted).toEqual(['"abc"']);
    await page.click('.edit-top .publish');
    await page.waitForSelector('.edit-status >> text=ya está al día');
  });

  it('sin haber entrado, el editor lleva a la portada', async () => {
    const page = await visit(`${ORIGIN}/editar`);
    await page.waitForSelector('.home');
    expect(new URL(page.url()).pathname).toBe('/');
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
