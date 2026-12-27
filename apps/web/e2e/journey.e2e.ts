import { createHmac } from 'node:crypto';
import type { Page } from 'playwright-core';
import { describe, expect, inject, it } from 'vitest';
import { text, visit } from './browser.ts';
import { ORIGIN } from './server.ts';

/** Entra como lo haría una persona: el botón, la vuelta de GitHub y la portada. */
async function signIn(id: number, login: string): Promise<Page> {
  const page = await visit(ORIGIN);
  let state = '';
  // GitHub no está: se apunta lo que se le manda y se vuelve con el código de esa persona.
  await page.route('**/auth/login', async (route) => {
    const res = await route.fetch({ maxRedirects: 0 });
    const to = new URL(res.headers()['location'] ?? '');
    state = to.searchParams.get('state') ?? '';
    await route.fulfill({
      headers: { 'content-type': 'text/html', 'set-cookie': res.headers()['set-cookie'] ?? '' },
      body: '',
    });
  });
  await page.click('text=Entrar con GitHub');
  await expect.poll(() => state).not.toBe('');
  await page.goto(`${ORIGIN}/auth/callback?code=soy-${id}-${login}&state=${state}`);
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
    await grace.click('.tabs >> text=Ciudad');
    await grace.getByLabel('Dirección', { exact: true }).fill('ciudad-grace');
    await grace.click('.tabs >> text=Edificios');
    await grace.click('.buildings .open >> nth=0');
    await grace.click('.tabs >> text=Datos');
    await grace.getByLabel('Nombre', { exact: true }).fill('Compilador');
    await saved(grace);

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

  it('su dueña puede ver su ciudad en directo con un clic', async () => {
    const grace = await signIn(51, 'grace');
    await grace.click('text=Editar mi ciudad');
    await grace.click('.tabs >> text=Invitados');
    await grace.click('text=Ver mi ciudad en directo');
    await grace.waitForSelector('.note.real >> text=lo que pasa de verdad');
    expect(new URL(grace.url()).hash).toBe('');
  });

  it('borra su cuenta y no queda nada', async () => {
    const eva = await signIn(52, 'eva');
    await eva.click('text=Crear mi ciudad');
    await eva.waitForSelector('.edit .scene canvas');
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
