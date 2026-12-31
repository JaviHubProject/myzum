import { execSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Page } from 'playwright-core';
import { describe, expect, inject, it } from 'vitest';
import { text, visit } from './browser.ts';
import { ORIGIN } from './server.ts';

/** GitHub no está: se apunta lo que se le manda y se vuelve con el código de esa persona. */
async function through(page: Page, id: number, login: string, leave: () => Promise<unknown>) {
  let state = '';
  await page.route('**/auth/login*', async (route) => {
    const res = await route.fetch({ maxRedirects: 0 });
    const to = new URL(res.headers()['location'] ?? '');
    state = to.searchParams.get('state') ?? '';
    await route.fulfill({
      headers: { 'content-type': 'text/html', 'set-cookie': res.headers()['set-cookie'] ?? '' },
      body: '',
    });
  });
  await leave();
  await expect.poll(() => state).not.toBe('');
  await page.goto(`${ORIGIN}/auth/callback?code=soy-${id}-${login}&state=${state}`);
}

/** Entra como lo haría una persona: el botón, la vuelta de GitHub y la portada. */
async function signIn(id: number, login: string): Promise<Page> {
  const page = await visit(ORIGIN);
  await through(page, id, login, () => page.click('text=Entrar con GitHub'));
  await page.waitForSelector(`.home >> text=Hola, ${login}`);
  return page;
}

/** Un aviso firmado, como los de GitHub. */
async function github(event: string, payload: object): Promise<void> {
  const body = JSON.stringify(payload);
  const signature = createHmac('sha256', inject('webhookSecret')).update(body).digest('hex');
  const res = await fetch(`${ORIGIN}/webhooks/github`, {
    method: 'POST',
    headers: { 'X-GitHub-Event': event, 'X-Hub-Signature-256': `sha256=${signature}` },
    body,
  });
  expect(res.status).toBe(202);
}
const REPO = { id: 990_001, name: 'compilador', private: false };
let run = 5000;
const build = (conclusion: 'success' | 'failure', branch: string) =>
  github('workflow_run', {
    action: 'completed',
    workflow: { name: 'CI' },
    workflow_run: {
      id: run++,
      run_attempt: 1,
      event: 'push',
      conclusion,
      head_branch: branch,
      head_sha: 'b'.repeat(40),
      updated_at: new Date().toISOString(),
      head_repository: { id: REPO.id },
      actor: { login: 'grace' },
      head_commit: { message: 'mensaje que nadie ha activado' },
    },
    repository: { ...REPO, owner: { id: 51, type: 'User' } },
    installation: { id: 7 },
  });

/** Un PDF mínimo con texto, código que se ejecutaría al abrirlo y metadatos. */
function pdfWith(lines: string[]): Buffer {
  const said = lines.map((l, i) => `BT /F1 20 Tf 50 ${760 - i * 30} Td (${l}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >> >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${said.length} >>\nstream\n${said}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Author (CANARY-autora) >>',
  ];
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => {
    const start = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return start;
  });
  const table = at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  const xref = out.length;
  out += `xref\n0 7\n0000000000 65535 f \n${table}trailer\n<< /Size 7 /Info 6 0 R /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

const saved = async (page: Page) => {
  await page.click('.edit-top .save');
  await page.waitForSelector('.edit-status >> text=Todo guardado');
};

describe('una persona nueva', () => {
  it('monta su ciudad, conecta un repo, invita a alguien y le corta el acceso', async () => {
    // 1. Entra y crea su ciudad con clics.
    const grace = await signIn(51, 'grace');
    await grace.click('text=Crear mi ciudad');
    await grace.waitForSelector('.edit .scene canvas');
    await grace.click('.tabs >> text=Invitados');
    expect(await text(grace, '.edit-panel')).toContain('Guarda tu ciudad');
    await grace.click('.tabs >> text=CV');
    // El PDF se puede elegir ya; sube al guardar.
    await grace.locator('.edit-panel input[type=file]').setInputFiles({
      name: 'cv.pdf',
      mimeType: 'application/pdf',
      buffer: pdfWith(['Primer CV']),
    });
    await grace.click('dialog[open] >> text=Usar este CV');
    expect(await text(grace, '.edit-panel')).toContain('Se publicará cuando guardes');
    await grace.click('.tabs >> text=Ciudad');
    await grace.getByLabel('Dirección', { exact: true }).fill('ciudad-grace');
    await grace.click('.tabs >> text=Edificios');
    await grace.click('text=Añadir proyecto');
    await grace.click('text=Empezar uno vacío');
    await grace.getByLabel('Nombre', { exact: true }).fill('Compilador');
    await saved(grace);

    // Recién guardada, ya se puede hacer lo que antes no.
    await grace.click('.edit-panel .back');
    await grace.click('.tabs >> text=CV');
    expect(await text(grace, '.edit-panel')).toContain('Subido, 1 página');
    await grace.click('.tabs >> text=Edificios');
    await grace.click('.buildings .open >> nth=0');

    // 2. Conecta un repo: instala la App en GitHub y vuelve.
    await grace.click('.tabs >> text=GitHub');
    await grace.waitForSelector('text=Todavía no has conectado');
    expect(await grace.locator('.edit-panel a[target=_blank]').getAttribute('href')).toBe(
      'https://github.com/apps/myzum-e2e/installations/new',
    );
    await github('installation', {
      action: 'created',
      installation: { id: 7, account: { id: 51, type: 'User' } },
      repositories: [REPO],
    });
    await grace.reload();
    await grace.click('.buildings .open >> nth=0');
    await grace.click('.tabs >> text=GitHub');
    await grace.getByLabel('Repositorio', { exact: true }).selectOption({ label: 'compilador' });
    await grace.getByLabel('Ramas y workflows').check();
    await saved(grace);

    // 3. Quien abre su dirección sin código no ve nada real, ni lo pide.
    const anyone = await visit(`${ORIGIN}/p/ciudad-grace`);
    const asked: string[] = [];
    anyone.on('request', (r) => asked.push(r.url()));
    await anyone.waitForSelector('.city.ready');
    await build('success', 'rama-uno');
    expect(await text(anyone, '.note')).toContain('inventada');
    await anyone.click('.enter');
    await anyone.waitForSelector('.office.ready');
    expect(await text(anyone, '.badge')).toBe('Inventada');
    expect(await anyone.content()).not.toContain('rama-uno');
    expect(asked.filter((u) => u.includes('/live'))).toEqual([]);

    // 4. Grace invita a alguien.
    await grace.click('.back');
    await grace.click('.tabs >> text=Invitados');
    await grace.click('text=Crear código');
    await grace.waitForSelector('.edit-status >> text=Escribe para quién es');
    await grace.getByLabel('Para quién es').fill('Marta');
    await grace.click('text=Crear código');
    const link = await text(grace, '.made code');
    expect(link).toMatch(/\/p\/ciudad-grace#k=[\w-]{43}$/);

    // 5. Marta abre el enlace: el código desaparece de la dirección y ve lo de verdad.
    const marta = await visit(link);
    await marta.waitForSelector('.note.real >> text=lo que pasa de verdad');
    expect(marta.url()).toBe(`${ORIGIN}/p/ciudad-grace`);
    await marta.waitForSelector('.city.ready');
    await marta.click('.enter');
    await marta.waitForSelector('.office.ready');
    await marta.waitForSelector('.feed >> text=rama-uno');
    expect(await text(marta, '.badge')).toBe('Real');
    await build('failure', 'rama-dos');
    await marta.waitForSelector('.feed li.is-fail >> text=rama-dos');
    // Solo lo que Grace ha activado.
    expect(await marta.content()).not.toMatch(/mensaje que nadie|@grace/);
    // Al recargar sigue dentro.
    await marta.reload();
    await marta.waitForSelector('.note.real >> text=lo que pasa de verdad');

    // 6. Quien solo tiene el código lo pega.
    await anyone.click('text=Tengo un código');
    await anyone.fill('#codigo', 'esto no es');
    await anyone.click('dialog >> text=Ver en directo');
    await anyone.waitForSelector('dialog >> text=no parece un código');
    await anyone.fill('#codigo', link.slice(-43));
    await anyone.click('dialog >> text=Ver en directo');
    await anyone.waitForSelector('.feed >> text=rama-dos');

    // 7. Grace lo anula: se corta en el momento, y se explica.
    await grace.click('.guests >> text=Anular');
    await grace.click('.guests >> text=Pulsa otra vez');
    await grace.waitForSelector('.edit-status >> text=Anulado');
    for (const guest of [marta, anyone]) {
      await guest.waitForSelector('.note >> text=ya no vale');
      expect(await text(guest, '.note')).toContain('inventada');
    }
    await build('success', 'rama-tres');
    await new Promise((next) => setTimeout(next, 500));
    expect(await marta.content()).not.toMatch(/rama-(?:uno|dos|tres)/);
    const again = await visit(link);
    await again.waitForSelector('.note >> text=ya no vale');
  });

  it('sube su CV: se publica una copia, no el archivo', async () => {
    const grace = await signIn(51, 'grace');
    await grace.click('text=Editar mi ciudad');
    await grace.click('.tabs >> text=CV');
    const pick = (name: string, buffer: Buffer) =>
      grace.locator('.edit-panel input[type=file]').setInputFiles({
        name,
        mimeType: 'application/pdf',
        buffer,
      });
    await pick('roto.pdf', Buffer.from('esto no es un PDF'));
    await grace.waitForSelector('.edit-status >> text=no se puede leer');
    await pick('cv.pdf', pdfWith(['Grace Demo', 'grace@example.com', 'Compiladores']));
    await grace.waitForSelector('dialog[open] .proofs img');
    expect(await text(grace, 'dialog[open] .warn')).toContain('correo o un teléfono');
    expect(await text(grace, 'dialog[open] .outgoing')).toContain('Compiladores');
    await grace.click('dialog[open] >> text=Publicar CV');
    await grace.waitForSelector('.edit-status >> text=Subido, 1 página');

    const page = await visit(`${ORIGIN}/p/ciudad-grace`);
    await page.click('.cv-open');
    const image = page.locator('.cv-sheets img');
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1654);
    const res = await fetch(`${ORIGIN}/cv/ciudad-grace/cv.pdf`);
    expect(res.headers.get('content-disposition')).toContain('attachment');
    const copy = Buffer.from(await res.arrayBuffer()).toString('latin1');
    expect(copy).toContain(Buffer.from('Compiladores').toString('hex'));
    expect(copy).not.toMatch(/JavaScript|CANARY/);
  });

  it('su dueña puede ver su ciudad en directo con un clic', async () => {
    const grace = await signIn(51, 'grace');
    await grace.click('text=Editar mi ciudad');
    await grace.click('.tabs >> text=Invitados');
    await grace.click('text=Ver mi ciudad en directo');
    await grace.waitForSelector('.note.real >> text=lo que pasa de verdad');
    expect(new URL(grace.url()).hash).toBe('');
  });

  it('conecta a su equipo de agentes y se les ve trabajar, solo a quien tiene un código', async () => {
    const home = realpathSync(mkdtempSync(join(tmpdir(), 'myzum-ia-')));
    const work = join(home, 'compilador');
    mkdirSync(work);
    const env = { PATH: process.env['PATH'], HOME: home, NODE_NO_WARNINGS: '1' };
    /** Lo que haría la IA: ejecutar en la carpeta del proyecto lo que dice el mensaje. */
    const sh = (order: string, input = '') =>
      execSync(order, { cwd: work, env, input, encoding: 'utf8' });
    const grace = await signIn(51, 'grace');
    await grace.click('text=Editar mi ciudad');
    await grace.click('.buildings .open >> nth=0');
    await grace.click('.tabs >> text=Oficina');
    await grace.click('.edit-panel button >> text=Conectar mi IA');
    await grace.getByLabel('¿Con qué IA trabajas en este proyecto?').selectOption('codex');
    await grace.click('.edit-panel button >> text=Copiar el mensaje para Codex');
    await grace.waitForSelector('.ai-wait >> text=Esperando a que se conecte');
    await grace.click('text=Ver el mensaje');
    const orders = (await text(grace, '.ask pre')).match(/^node .+$/gm) ?? [];
    expect(orders).toHaveLength(2);
    const [download = '', connect = ''] = orders;
    sh(download);
    const said = sh(connect);
    expect(said).toContain('Conectado: Codex');
    await grace.waitForSelector('.ai-wait >> text=Conectada');
    // El mismo mensaje no sirve otra vez.
    sh(download);
    expect(() => sh(connect)).toThrow();

    const plan = {
      rooms: [{ kind: 'testing', es: 'Banco de pruebas' }],
      team: [{ id: 'jefe', name: 'Capitana', room: 'Banco de pruebas' }],
    };
    writeFileSync(join(work, 'myzum-oficina.json'), JSON.stringify(plan));
    sh(/node .+ proponer .+/.exec(said)?.[0] ?? '');
    // Se coloca sola en el borrador, y no se publica hasta guardar.
    await grace.waitForSelector('.edit-status >> text=Hecho: una sala y un agente');
    await grace.waitForSelector('.edit-panel summary >> text=Banco de pruebas');
    expect(await (await fetch(`${ORIGIN}/api/p/ciudad-grace`)).text()).not.toContain('Capitana');
    // La plantilla: se ve quién sobra, y de un clic se queda solo su equipo.
    const crowd = grace.locator('.staff li');
    expect(await crowd.count()).toBeGreaterThan(1);
    await grace.locator('.staff').scrollIntoViewIfNeeded();
    await grace.waitForTimeout(1200);
    await grace.screenshot({ path: '/tmp/s1.png' });
    await grace.click('.edit-panel button >> text=Dejar solo a mi equipo de IA');
    await grace.waitForSelector('.edit-status >> text=Fuera de la plantilla');
    expect(await crowd.allInnerTexts()).toEqual([expect.stringContaining('Capitana')]);
    await saved(grace);

    // Desde aquí, lo que cuentan los hooks que ha dejado puestos.
    const { hooks } = JSON.parse(readFileSync(join(home, '.codex/hooks.json'), 'utf8')) as {
      hooks: Record<string, { hooks: { command: string }[] }[]>;
    };
    const does = (event: string, over: object = {}) =>
      sh(
        hooks[event]?.[0]?.hooks[0]?.command ?? '',
        JSON.stringify({
          ...{ hook_event_name: event, session_id: 'una', cwd: work, ...over },
        }),
      );
    does('PreToolUse', { tool_name: 'Bash', tool_input: { command: 'CANARY' } });

    // Al entrar ya se ve lo que está haciendo, y lo siguiente llega solo.
    await grace.click('.edit-panel button >> text=Verla trabajar en directo');
    await grace.waitForSelector('.city.ready');
    await grace.click('.enter');
    await grace.waitForSelector('.office.ready');
    await grace.waitForSelector('.crew-now >> text=Ejecutando y probando');
    does('PermissionRequest');
    await grace.waitForSelector('.crew-now >> text=Espera un permiso');
    does('Stop');
    await grace.waitForSelector('.crew-now .is-done');

    // Quien no tiene código no se entera ni de que existe.
    does('UserPromptSubmit');
    const anyone = await visit(`${ORIGIN}/p/ciudad-grace`);
    await anyone.waitForSelector('.city.ready');
    await anyone.click('.enter');
    await anyone.waitForSelector('.office.ready');
    expect(await anyone.locator('.crew-now li, .tag.hired, .tag.stuck').count()).toBe(0);
  });

  it('pone un edificio en simulado: lo real deja de verse, y dentro cada cual elige', async () => {
    const grace = await signIn(51, 'grace');
    await grace.click('text=Editar mi ciudad');
    await grace.click('.buildings .open >> nth=0');
    await grace.click('.tabs >> text=Oficina');
    await grace.click('.choices >> text=Simulado');
    await saved(grace);
    // A su dueña, su ciudad se le abre con código sin pedir nada.
    await grace.click('.see');
    await grace.waitForSelector('.city.ready');
    await grace.click('.enter');
    await grace.waitForSelector('.office.ready');
    const modes = grace.locator('.visit .seg button');
    expect(await modes.allInnerTexts()).toEqual(['En calma', 'Simulado']);
    expect(await text(grace, '.sim .badge')).toBe('Inventada');
    await grace.click('.visit >> text=En calma');
    expect(await grace.locator('.sim').isVisible()).toBe(false);
    await grace.click('.visit >> text=Simulado');
    await grace.click('.actions >> text=Lanzar una alerta');
    await grace.waitForSelector('.panel .state >> text=simulado');
  });

  it('sale en Explorar si quiere, se guarda como favorita y se puede denunciar y retirar', async () => {
    const grace = await signIn(51, 'grace');
    await grace.click('text=Explorar ciudades');
    await grace.waitForSelector('.paper >> text=Todavía no hay ninguna');
    await grace.goto(`${ORIGIN}/editar`);
    await grace.click('.tabs >> text=Ciudad');
    await grace.getByLabel('Salir en Explorar').check();
    await saved(grace);

    // Alguien pasea por la ciudad, vuelve a Explorar y la guarda.
    const guest = await visit(`${ORIGIN}/p/ada-demo`);
    await guest.click('a.brand');
    await guest.click('.star');
    await guest.reload();
    expect(await text(guest, '.paper')).toContain('Tus favoritas');
    await guest.click('.cities a');
    await guest.click('.top .seg >> text=Texto');
    expect(await text(guest, '.page-foot')).toContain('En tus favoritas');
    await guest.click('text=Denunciar esta página');
    await guest.click('dialog >> text=publicidad');
    await guest.waitForSelector('dialog >> text=Gracias por avisar');

    // Quien modera la retira y la devuelve.
    const mod = await signIn(53, 'moderadora');
    await mod.click('text=Moderar');
    await mod.waitForSelector('.cities >> text=ciudad-grace');
    expect(await text(mod, '.cities')).toContain('Es publicidad o un engaño: 1');
    await mod.click('.cities >> text=Retirar');
    await mod.waitForSelector('.cities >> text=Devolver');
    await guest.reload();
    await guest.waitForSelector('main.notice');
    await grace.goto(ORIGIN);
    expect(await text(grace, '.home-status')).toContain('ha retirado tu ciudad');
    // También buscándola por su dirección, copiada entera.
    await mod.reload();
    await mod.getByLabel('Buscar una página').fill(`${ORIGIN}/p/ciudad-grace`);
    await mod.click('.look-up button');
    await mod.click('.look-up + div >> text=Devolver');
    await mod.waitForSelector('.look-up + div >> text=Retirar');
    await guest.reload();
    await guest.waitForSelector('.page-foot');
    await guest.click('.page-foot >> text=Privacidad');
    await guest.waitForSelector('.paper h1 >> text=Privacidad');
    expect(await text(guest, '.paper')).toContain('responde de tus datos');
    await guest.click('.lang');
    await guest.waitForSelector('.paper h1 >> text=Privacy');
  });

  it('elige sus proyectos de GitHub, los ve construir y los conecta', async () => {
    const leo = await signIn(54, 'leo');
    // Si no hay lista, se ofrece volver a entrar; y si vuelve, sigue por donde iba.
    await leo.route('**/api/my/projects', (route) => route.fulfill({ status: 502, body: '{}' }));
    await leo.click('text=Crear mi ciudad');
    await leo.waitForSelector('text=¿Qué quieres construir?');
    expect(await leo.locator('.edit-panel .again').getAttribute('href')).toBe(
      '/auth/login?volver=editar',
    );
    await leo.unroute('**/api/my/projects');
    await leo.click('text=Volver a probar');
    await leo.waitForSelector('.repos');
    // Los de otros (copias) no salen.
    expect(await leo.locator('.repos strong').allTextContents()).toEqual(['brujula', 'faro']);
    await leo.click('.edit-top .save');
    await leo.waitForSelector('.edit-status >> text=Añade al menos un proyecto');
    await leo.click('.repos >> text=brujula');
    await leo.click('.repos >> text=faro');
    // Las obras duran unos segundos: se apunta lo que va diciendo, que en una máquina lenta se escapa.
    const told = await leo.evaluateHandle(() => {
      const said: string[] = [];
      const status = document.querySelector('.edit-status');
      const note = () => said.push(status?.textContent ?? '');
      if (status) new MutationObserver(note).observe(status, { childList: true });
      return said;
    });
    await leo.click('text=Construir 2 edificios');
    await leo.waitForSelector('.edit-status >> text=Tu ciudad está lista');
    expect((await told.jsonValue()).join('\n')).toMatch(/2 edificios en obras/);
    await leo.click('.buildings .open >> text=brujula');
    await leo.click('.tabs >> text=Datos');
    expect(await leo.getByLabel('Qué es').first().inputValue()).toBe('Orienta a quien se pierde.');
    await leo.click('.edit-panel .back');

    // El permiso, con los dos ya marcados. Al volver a la pestaña, conectado sin recargar.
    expect(await leo.locator('.connect a').getAttribute('href')).toBe(
      'https://github.com/apps/myzum-e2e/installations/new/permissions?suggested_target_id=54&repository_ids%5B%5D=5400&repository_ids%5B%5D=5401',
    );
    await github('installation', {
      action: 'created',
      installation: { id: 8, account: { id: 54, type: 'User' } },
      repositories: [
        { id: 5400, name: 'brujula', private: false },
        { id: 5401, name: 'faro', private: false },
      ],
    });
    // GitHub deja su pestaña en Myzum: no enseña una ciudad vacía, manda a la de siempre.
    const back = await leo.context().newPage();
    await through(back, 54, 'leo', () =>
      back.goto(`${ORIGIN}/editar?installation_id=8&setup_action=install`),
    );
    await back.waitForSelector('text=GitHub ya está conectado');
    expect(new URL(back.url()).search).toBe('');
    await back.click('text=abrir el editor aquí');
    await back.waitForSelector('.edit-status >> text=Aquí sigue lo que dejaste');
    expect(await back.locator('.buildings .open').allTextContents()).toEqual(['brujula', 'faro']);
    await back.close();
    await leo.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await leo.waitForSelector('.edit-status >> text=Conectado');
    expect(await leo.locator('.connect').count()).toBe(0);
    await leo.click('.tabs >> text=Ciudad');
    await leo.getByLabel('Dirección', { exact: true }).fill('ciudad-leo');
    // Recargar sin haber guardado no pierde nada, y una vez guardado no queda copia.
    await leo.reload();
    await leo.waitForSelector('.edit-status >> text=Aquí sigue lo que dejaste');
    await saved(leo);
    expect(await leo.evaluate(() => localStorage.getItem('myzum-borrador'))).toBeNull();
    // Uno público ya conectado se lee desde aquí, sin volver a pasar por GitHub.
    const parts = [
      { kind: 'mobile', name: 'App' },
      { kind: 'cicd', name: 'CI/CD' },
    ];
    await leo.route('**/api/my/projects/5400', (route) =>
      route.fulfill({ json: { id: 5400, name: 'brujula', links: [], parts } }),
    );
    await leo.click('.tabs >> text=Edificios');
    await leo.click('.buildings .open >> text=brujula');
    await leo.click('.tabs >> text=GitHub');
    await leo.click('text=Traer sus datos de GitHub');
    await leo.click('.edit-panel button >> text=Poner sus departamentos reales');
    await leo.waitForSelector('.edit-status >> text=La oficina ya tiene los departamentos');
    await leo.click('.tabs >> text=Oficina');
    await leo.waitForSelector('.edit-panel summary >> text=App');
    const page = await visit(`${ORIGIN}/p/ciudad-leo`);
    await page.click('.top .seg >> text=Texto');
    expect(await text(page, 'main')).toContain('Orienta a quien se pierde.');
  });

  it('asocia un repo privado y el edificio se rellena, sin decir cómo se llama', async () => {
    const mia = await signIn(55, 'mia');
    await mia.click('text=Crear mi ciudad');
    // Sale al elegir, aunque no esté entre los públicos; y dónde se marca el que no salga (ADR 0050).
    await mia.waitForSelector('.repos >> text=brujula');
    expect(await text(mia, '.others')).toMatch(/^taller-secreto\s+privado · Ordena un taller/);
    expect(await mia.getByText('Elegir repositorios en GitHub').getAttribute('href')).toBe(
      'https://github.com/apps/myzum-e2e/installations/new',
    );
    await mia.click('.others button');
    await mia.waitForSelector('.edit-status >> text=Ponle el nombre');
    expect(await mia.getByLabel('Nombre', { exact: true }).inputValue()).toBe('Proyecto nuevo');
    await mia.click('text=Enseñar este edificio');
    expect(await mia.getByLabel('Qué es').first().inputValue()).toBe('Ordena un taller.');
    expect(await mia.getByLabel('Tecnologías').inputValue()).toBe('TypeScript, CSS');
    await mia.getByLabel('Nombre', { exact: true }).fill('Taller');
    // Su IA propone la oficina: se pega lo que conteste y queda montada (ADR 0051).
    await mia.click('.tabs >> text=Oficina');
    await mia.click('.edit-panel button >> text=Conectar mi IA');
    await mia.getByLabel('¿Con qué IA trabajas en este proyecto?').selectOption('other');
    await mia.click('text=Ver el mensaje');
    expect(await text(mia, '.ask pre')).toContain('El repositorio es privado');
    const answer = {
      rooms: [
        { kind: 'backend', es: 'Banco de trabajo', en: 'Workbench' },
        { kind: 'testing', es: 'Control de calidad' },
      ],
      team: [{ id: 'jefe', name: 'Maestra', room: 'Banco de trabajo' }],
    };
    await mia
      .getByLabel('Pega aquí su respuesta')
      .fill(`Aquí tienes:\n\`\`\`json\n${JSON.stringify(answer)}\n\`\`\``);
    await mia.waitForSelector('.edit-status >> text=Hecho: 2 salas y un agente');
    await mia.waitForSelector('.edit-panel summary >> text=Control de calidad');
    await mia.click('.edit-panel .back');
    await mia.click('.tabs >> text=Ciudad');
    await mia.getByLabel('Dirección', { exact: true }).fill('ciudad-mia');
    await saved(mia);
    const seen = await (await fetch(`${ORIGIN}/api/p/ciudad-mia`)).text();
    expect(seen).toContain('Ordena un taller.');
    expect(seen).toContain('Workbench');
    expect(seen).toContain('Maestra');
    // Con quién se corresponde solo lo sabe su dueña (ADR 0045).
    expect(seen).not.toContain('jefe');
    expect(seen).not.toContain('secreto');
  });

  it('borra su cuenta y no queda nada', async () => {
    const eva = await signIn(52, 'eva');
    await eva.click('text=Crear mi ciudad');
    await eva.waitForSelector('.edit .scene canvas');
    await eva.click('text=Empezar uno vacío');
    await eva.click('.edit-panel .back');
    await eva.click('.tabs >> text=Ciudad');
    await eva.getByLabel('Dirección', { exact: true }).fill('ciudad-eva');
    await saved(eva);
    await eva.click('.tabs >> text=Copia');
    await eva.locator('.edit-panel input[type=text]').fill('eva');
    await eva.click('text=Borrar todo');
    await eva.waitForSelector('.home >> text=Entrar con GitHub');
    expect((await fetch(`${ORIGIN}/api/p/ciudad-eva`)).status).toBe(404);
  });
});
