import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createEditor } from '../src/edit-app.ts';
import { loginsIn } from '../src/platform-page.ts';
import { configFor, manifestFor, Platform } from '../src/platform.ts';
import { Note } from '../src/release.ts';
import type { Run } from '../src/release.ts';

const repo = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));
const WRANGLER = readFileSync(repo('apps/worker/wrangler.jsonc'), 'utf8');
const DEMO = readFileSync(repo('examples/demo.myzum.yaml'), 'utf8');
const base = mkdtempSync(join(tmpdir(), 'myzum-plataforma-'));
afterAll(() => rmSync(base, { recursive: true, force: true }));

const HOST = 'myzum.ada-demo.workers.dev';
const DB = '11111111-2222-4333-8444-555555555555';
const SECRET = 'CANARY-client-secret';
const HOOK = 'CANARY-webhook-secret';
const PEM = 'CANARY-private-key';
const ORIGIN = 'http://localhost:8788';

let n = 0;
let root = '';
let state = '';
let calls: { args: string[]; input: string; config: string }[] = [];
let asked: string[] = [];
/** Lo que falla, si algo falla: un trozo de la orden de Wrangler. */
let broken = '';
let databases: { name: string; uuid: string }[] = [];
let converted: unknown;
let now = 1_000_000;
let platform: Platform;
let queue = Promise.resolve();

const COMMIT = 'c'.repeat(40);
let head = COMMIT;
/** Mientras no sea falso, la web nueva no contesta. */
let silent = false;

const exec: Run = (command, args, _m, input = '') => {
  if (command === 'git') return Promise.resolve(`${head}\n`);
  const line = args.slice(1).join(' ');
  const at = args.indexOf('--config');
  const config = at > 0 ? readFileSync(args[at + 1]!, 'utf8') : '';
  calls.push({ args: args.slice(1), input, config });
  if (broken && line.includes(broken)) return Promise.reject(new Error(`falla con ${input}`));
  if (line.startsWith('d1 list')) return Promise.resolve(`aviso\n${JSON.stringify(databases)}`);
  if (line.startsWith('d1 create')) databases.push({ name: 'myzum-index', uuid: DB });
  return Promise.resolve(line.startsWith('deploy') ? `Subido\n  https://${HOST}\n` : '');
};
const get = ((url: string) => {
  asked.push(url);
  if (url.includes('/conversions')) {
    return Promise.resolve(
      converted ? Response.json(converted) : new Response(null, { status: 404 }),
    );
  }
  const login = /\/users\/(.+)$/.exec(url)?.[1];
  if (login) {
    return Promise.resolve(
      login === 'nadie'
        ? new Response(null, { status: 404 })
        : Response.json({ id: login.length * 100, login }),
    );
  }
  return Promise.resolve(new Response(null, { status: silent ? 503 : 200 }));
}) as typeof fetch;
const start = () =>
  new Platform({
    root,
    exec,
    state,
    get,
    now: () => now,
    pause: 0,
    line: (job) => (queue = queue.then(job)),
  });

beforeEach(() => {
  root = join(base, String(n++));
  state = join(root, 'estado');
  mkdirSync(join(root, 'apps/worker'), { recursive: true });
  mkdirSync(join(root, 'apps/web/dist/pages'), { recursive: true });
  writeFileSync(join(root, 'apps/web/dist/index.html'), 'x');
  writeFileSync(join(root, 'apps/web/dist/pages/ada.json'), 'x');
  writeFileSync(join(root, 'apps/worker/wrangler.jsonc'), WRANGLER);
  writeFileSync(join(root, 'apps/web/.site-host'), 'myzum-portfolio.ada-demo.workers.dev\n');
  new Note('compilado', state).write('100');
  new Note('version', state).write(COMMIT);
  [calls, asked, databases, broken, head, silent] = [[], [], [], '', COMMIT, false];
  converted = {
    slug: 'myzum-ada',
    client_id: 'Iv1.demo',
    client_secret: SECRET,
    webhook_secret: HOOK,
    pem: PEM,
    owner: { id: 41, login: 'ada' },
  };
  platform = start();
});

const varsOf = (args: string[]) =>
  Object.fromEntries(
    args.flatMap((a, i) => (args[i - 1] === '--var' ? [a.split(/:(.*)/s).slice(0, 2)] : [])),
  ) as Record<string, string>;
const deploys = () => calls.filter((c) => c.args[0] === 'deploy');
const ready = async () => {
  platform.prepare();
  await queue;
  platform.finish('codigo-de-github', platform.trip());
  await queue;
};
/** Todo lo que ha quedado escrito en el disco. */
const onDisk = (dir = root): string =>
  readdirSync(dir, { withFileTypes: true })
    .map((f) =>
      f.isDirectory() ? onDisk(join(dir, f.name)) : readFileSync(join(dir, f.name), 'utf8'),
    )
    .join('\n');

describe('la configuración', () => {
  it('cambia solo la base de datos y la dirección, y se niega si el archivo ya no es el que era', () => {
    const made = configFor(WRANGLER, DB);
    expect(made).toContain(`"database_id": "${DB}"`);
    expect(made).toContain('"workers_dev": true');
    expect(made.split('\n').filter((l, i) => l !== WRANGLER.split('\n')[i])).toHaveLength(2);
    expect(() => configFor(made, DB)).toThrow();
  });

  it('la App pide solo lectura, y ni una palabra del código (ADR 0007)', () => {
    const app = manifestFor(HOST, 'Myzum ada');
    expect(app.default_permissions).toEqual({
      metadata: 'read',
      actions: 'read',
      checks: 'read',
      security_events: 'read',
      vulnerability_alerts: 'read',
    });
    expect(app.default_events).not.toContain('push');
    expect(app.default_events).toContain('workflow_job');
    expect(app.callback_urls).toEqual([`https://${HOST}/auth/callback`]);
  });
});

describe('ponerla en marcha', () => {
  it('sin una página publicada no se sabe dónde ponerla', () => {
    for (const site of ['', 'ada.example', 'a/b.workers.dev']) {
      writeFileSync(join(root, 'apps/web/.site-host'), site);
      expect(start().status().step, site).toBe('no-site');
      expect(start().prepare()).toBe(false);
    }
    expect(calls).toEqual([]);
  });

  it('crea la base una sola vez, migra antes de subir y nadie puede entrar todavía', async () => {
    expect(platform.status()).toMatchObject({ step: 'prepare', host: HOST });
    expect(platform.prepare()).toBe(true);
    expect(platform.prepare()).toBe(false);
    expect(platform.status().doing).not.toBe('');
    await queue;
    expect(platform.status()).toMatchObject({ step: 'github', doing: '', why: '' });
    expect(calls.map((c) => c.args.slice(0, 2).join(' '))).toEqual([
      'deployments list',
      'd1 list',
      'd1 create',
      'd1 list',
      'deployments list',
      'd1 migrations',
      'deploy --config',
    ]);
    expect(deploys()[0]!.config).toContain(DB);
    expect(varsOf(deploys()[0]!.args)).toEqual({
      ALLOWED_HOSTS: HOST,
      HSTS_HOST: HOST,
      GITHUB_APP_SLUG: '',
      ADMIN_GITHUB_IDS: '',
      OPERATOR_LOGIN: '',
      INVITED_GITHUB_IDS: '',
      OPEN_SIGNUP: '',
    });
    // Ni rastro de la configuración, ni de las páginas del sitio personal.
    expect(existsSync(join(root, 'apps/worker/wrangler.platform.jsonc'))).toBe(false);
    expect(existsSync(join(root, 'apps/web/dist/pages'))).toBe(false);
    // Con la base ya creada, volver a empezar la usa.
    rmSync(state, { recursive: true });
    platform = start();
    platform.prepare();
    await queue;
    expect(calls.filter((c) => c.args[1] === 'create')).toHaveLength(1);
  });

  it('si Cloudflare falla se dice, no se da por hecho y se puede repetir', async () => {
    broken = 'migrations';
    platform.prepare();
    await queue;
    expect(platform.status()).toMatchObject({ step: 'prepare', doing: '' });
    expect(platform.status().why).not.toBe('');
    expect(deploys()).toEqual([]);
    broken = '';
    platform.prepare();
    await queue;
    expect(platform.status()).toMatchObject({ step: 'github', why: '' });
  });

  it('las claves van por la entrada de Wrangler y no quedan en ningún sitio', async () => {
    await ready();
    expect(platform.status()).toMatchObject({
      step: 'ready',
      why: '',
      half: false,
      app: { slug: 'myzum-ada', owner: { id: 41, login: 'ada' } },
    });
    const sent = calls.filter((c) => c.input);
    expect(sent.map((c) => c.args)).toEqual([['secret', 'bulk', '--name', 'myzum']]);
    expect(JSON.parse(sent[0]!.input)).toEqual({
      GITHUB_CLIENT_ID: 'Iv1.demo',
      GITHUB_CLIENT_SECRET: SECRET,
      GITHUB_WEBHOOK_SECRET: HOOK,
    });
    expect(JSON.stringify(calls.map((c) => c.args))).not.toContain('CANARY');
    expect(onDisk()).not.toContain('CANARY');
    expect(JSON.stringify([platform.status(), platform])).not.toContain('CANARY');
    // Quien la crea entra, modera y responde.
    expect(varsOf(deploys().at(-1)!.args)).toMatchObject({
      GITHUB_APP_SLUG: 'myzum-ada',
      ADMIN_GITHUB_IDS: '41',
      INVITED_GITHUB_IDS: '41',
      OPERATOR_LOGIN: 'ada',
      OPEN_SIGNUP: '',
    });
  });

  it('si las claves no llegan a Cloudflare, se reintenta sin volver a crear la App', async () => {
    platform.prepare();
    await queue;
    broken = 'secret bulk';
    platform.finish('codigo-de-github', platform.trip());
    await queue;
    expect(platform.status()).toMatchObject({ step: 'github', half: true });
    expect(platform.status().why).toBe('Cloudflare no ha guardado las claves de GitHub');
    expect(platform.busy()).toBe(true);
    broken = '';
    expect(platform.retry()).toBe(true);
    await queue;
    expect(platform.status()).toMatchObject({ step: 'ready', half: false, why: '' });
    expect(asked.filter((u) => u.includes('conversions'))).toHaveLength(1);
    expect(platform.busy()).toBe(false);
  });

  it('la vuelta de GitHub solo vale una vez, a tiempo y con lo que se mandó', async () => {
    platform.prepare();
    await queue;
    const trip = platform.trip();
    expect(platform.finish('codigo-de-github', 'otra-cosa')).toBe(false);
    expect(platform.finish('codigo-de-github', undefined)).toBe(false);
    expect(platform.finish('../../user', trip)).toBe(false);
    now += 60 * 60_000;
    expect(platform.finish('codigo-de-github', trip)).toBe(false);
    expect(platform.trip()).not.toBe(trip);
    expect(platform.finish('codigo-de-github', platform.trip())).toBe(true);
    await queue;
    expect(platform.finish('codigo-de-github', platform.trip())).toBe(false);
    expect(asked.filter((u) => u.includes('conversions'))).toHaveLength(1);
  });

  it('en otra cuenta de Cloudflare no crea ni sustituye nada', async () => {
    broken = 'deployments list';
    platform.prepare();
    await queue;
    expect(platform.status()).toMatchObject({ step: 'prepare' });
    expect(platform.status().why).toContain('myzum-portfolio');
    expect(calls).toHaveLength(1);
  });

  it('con una actualización a medias no sube una mezcla', async () => {
    head = 'd'.repeat(40);
    platform.prepare();
    await queue;
    expect(platform.status().why).toContain('a medio actualizar');
    expect(deploys()).toEqual([]);
  });

  it('un reinicio antes de entregar las claves se dice, y se puede crear otra App', async () => {
    platform.prepare();
    await queue;
    broken = 'secret bulk';
    platform.finish('codigo-de-github', platform.trip());
    await queue;
    platform = start();
    expect(platform.status()).toMatchObject({ step: 'github', half: false, lost: true });
    expect(platform.letIn(['bea'], true)).toBe(false);
    broken = '';
    converted = { ...(converted as object), slug: 'myzum-ada-2' };
    expect(platform.finish('codigo-de-github', platform.trip())).toBe(true);
    await queue;
    expect(platform.status()).toMatchObject({ step: 'ready', lost: false });
    expect(platform.status().app?.slug).toBe('myzum-ada-2');
    expect(start().status()).toMatchObject({ step: 'ready' });
  });

  it('un reinicio mientras se está en GitHub no pierde la vuelta', async () => {
    platform.prepare();
    await queue;
    const trip = platform.trip();
    expect(onDisk(state)).not.toContain(trip);
    platform = start();
    // Que alguien abra la página entretanto tampoco la estropea.
    platform.trip();
    expect(platform.finish('codigo-de-github', trip)).toBe(true);
    await queue;
    expect(platform.status().step).toBe('ready');
  });

  it('abrir la página, o unas claves que no entran, no paran las actualizaciones para siempre', async () => {
    platform.prepare();
    await queue;
    platform.trip();
    expect(platform.busy()).toBe(false);
    broken = 'secret bulk';
    platform.finish('codigo-de-github', platform.trip());
    await queue;
    expect(platform.busy()).toBe(true);
    now += 61 * 60_000;
    expect(platform.busy()).toBe(false);
  });

  it('si GitHub responde otra cosa, no se sigue', async () => {
    platform.prepare();
    await queue;
    for (const bad of [
      null,
      {},
      { ...(converted as object), owner: null },
      { ...(converted as object), slug: 'a b' },
    ]) {
      converted = bad;
      const trip = platform.trip();
      expect(platform.finish('codigo-de-github', trip)).toBe(true);
      await queue;
      expect(platform.finish('codigo-de-github', trip)).toBe(false);
      expect(platform.status()).toMatchObject({ step: 'github', half: false });
      expect(platform.status().why).not.toBe('');
    }
    expect(calls.some((c) => c.args[0] === 'secret')).toBe(false);
  });
});

describe('ya en marcha', () => {
  it('deja entrar a quien se diga, por su número', async () => {
    await ready();
    platform.letIn(['Bea', 'bea', 'cleo', 'ada'], false);
    await queue;
    expect(platform.status().people).toEqual([
      { id: 300, login: 'bea' },
      { id: 400, login: 'cleo' },
      { id: 300, login: 'ada' },
    ]);
    expect(varsOf(deploys().at(-1)!.args)).toMatchObject({
      INVITED_GITHUB_IDS: '41,300,400,300',
      OPEN_SIGNUP: '',
    });
    platform.letIn([], true);
    await queue;
    expect(varsOf(deploys().at(-1)!.args)).toMatchObject({
      INVITED_GITHUB_IDS: '41',
      OPEN_SIGNUP: 'si',
    });
    // Alguien que no existe no cambia nada.
    platform.letIn(['nadie'], false);
    await queue;
    expect(platform.status()).toMatchObject({ people: [], open: true });
    expect(platform.status().why).toContain('nadie');
  });

  it('si algo falla al quitar a alguien, reintentar no lo devuelve', async () => {
    await ready();
    platform.letIn(['bea'], true);
    await queue;
    silent = true;
    platform.letIn([], false);
    await queue;
    expect(platform.status().why).toContain('aún no responde');
    silent = false;
    // Lo pida su dueño o lo haga el servicio solo.
    expect(await platform.keepUp()).toBe('updated');
    platform.retry();
    await queue;
    for (const { args } of deploys().slice(-2)) {
      expect(varsOf(args)).toMatchObject({ INVITED_GITHUB_IDS: '41', OPEN_SIGNUP: '' });
    }
  });

  it('se pone al día con cada versión, y si falla no insiste sin parar', async () => {
    expect(await platform.keepUp()).toBe('nothing');
    await ready();
    const before = deploys().length;
    expect(await platform.keepUp()).toBe('nothing');
    new Note('compilado', state).write('200');
    broken = 'deploy --config';
    expect(await platform.keepUp()).toBe('failed');
    expect(await platform.keepUp()).toBe('nothing');
    broken = '';
    now += 61 * 60_000;
    expect(await platform.keepUp()).toBe('updated');
    expect(await platform.keepUp()).toBe('nothing');
    expect(deploys()).toHaveLength(before + 2);
    expect(varsOf(deploys().at(-1)!.args)).toMatchObject({ INVITED_GITHUB_IDS: '41' });
  });

  it('los nombres se comprueban antes de preguntar a nadie', () => {
    expect(loginsIn(' ada, @bea\ncleo-2 ')).toEqual(['ada', 'bea', 'cleo-2']);
    expect(loginsIn('')).toEqual([]);
    for (const bad of ['a/b', '../user', '-ada', 'a--b', '<b>', 'x'.repeat(40)]) {
      expect(loginsIn(bad), bad).toHaveProperty('why');
    }
    expect(loginsIn(Array(51).fill('a').join(' '))).toHaveProperty('why');
  });
});

describe('la página', () => {
  const file = join(base, 'ada.myzum.yaml');
  writeFileSync(file, DEMO);
  const editorOf = (p?: Platform) => createEditor(file, join(base, 'dist'), undefined, p);
  const page = async (e = editorOf(platform)) => {
    const res = await e.fetch(new Request(`${ORIGIN}/plataforma`));
    return { res, html: await res.text(), e };
  };
  const send = (e: ReturnType<typeof editorOf>, what: string, form: object, headers: object) =>
    e.fetch(
      new Request(`${ORIGIN}/plataforma/${what}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
        body: new URLSearchParams(form as Record<string, string>).toString(),
      }),
    );
  const csrfOf = (html: string) => /name="csrf" value="([0-9a-f]{64})"/.exec(html)?.[1] ?? '';

  it('solo existe en el servicio', async () => {
    expect((await page(editorOf())).res.status).toBe(404);
  });

  it('solo hace algo si lo pide ella misma', async () => {
    const { html, e } = await page();
    const csrf = csrfOf(html);
    for (const [form, headers] of [
      [{ csrf }, {}],
      [{ csrf }, { Origin: 'https://otra.test' }],
      [{ csrf: 'x' }, { Origin: ORIGIN }],
      [{}, { Origin: ORIGIN }],
    ] as const) {
      expect((await send(e, 'preparar', form, headers)).status).toBe(403);
    }
    expect((await e.fetch(new Request(`${ORIGIN}/plataforma/preparar`))).status).toBe(404);
    expect(calls).toEqual([]);
    const res = await send(e, 'preparar', { csrf }, { Origin: ORIGIN });
    expect([res.status, res.headers.get('Location')]).toEqual([303, '/plataforma']);
    expect((await page(e)).html).toContain('http-equiv="refresh"');
    await queue;
    expect(platform.status().step).toBe('github');
  });

  it('no lleva JavaScript, y solo puede mandar formularios a sí misma y a GitHub', async () => {
    const { res, html } = await page();
    const csp = res.headers.get('Content-Security-Policy') ?? '';
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("form-action 'self' https://github.com;");
    expect(csp).not.toMatch(/script-src|unsafe/);
    expect(html).not.toContain('<script');
    const style = /<style>([^]*)<\/style>/.exec(html)?.[1] ?? '';
    const hash = createHash('sha256').update(style).digest('base64');
    expect(csp).toContain(`style-src 'sha256-${hash}'`);
    // Sin esto el navegador no dice de dónde sale el formulario, y se rechazaría.
    expect(res.headers.get('Referrer-Policy')).toBe('strict-origin');
    // El editor sigue con la suya.
    const other = await editorOf(platform).fetch(new Request(`${ORIGIN}/api/me`));
    expect(other.headers.get('Content-Security-Policy')).toContain("form-action 'self';");
  });

  it('de principio a fin, y lo escrito no se cuela como HTML', async () => {
    platform.prepare();
    await queue;
    const { html, e } = await page();
    const manifest = /name="manifest" value="([^"]+)"/.exec(html)?.[1]?.replaceAll('&quot;', '"');
    expect(JSON.parse(manifest ?? '')).toMatchObject({
      redirect_url: `${ORIGIN}/plataforma/github`,
    });
    const sent = /settings\/apps\/new\?state=([0-9a-f]{64})"/.exec(html)?.[1];
    // Una vuelta que no es la esperada se dice, sin repetir lo que traiga.
    await e.fetch(new Request(`${ORIGIN}/plataforma/github?code=CANARY-otro&state=CANARY`));
    const wrong = (await page(e)).html;
    expect(wrong).toContain('GitHub ha vuelto tarde');
    expect(wrong).not.toContain('CANARY');
    const back = `/plataforma/github?code=codigo-de-github&state=${sent}`;
    expect((await e.fetch(new Request(`${ORIGIN}${back}`))).status).toBe(303);
    await queue;
    const done = await page(e);
    expect(done.html).toContain('En marcha');
    expect(done.html).not.toContain('CANARY');
    const form = { csrf: csrfOf(done.html), people: '<img src=x>', open: 'no' };
    await send(e, 'personas', form, { Origin: ORIGIN });
    const bad = await page(e);
    expect(bad.html).toContain('no es un usuario de GitHub');
    expect(bad.html).not.toContain('<img');
    await send(e, 'personas', { ...form, people: 'bea' }, { Origin: ORIGIN });
    await queue;
    expect((await page(e)).html).toMatch(/<textarea[^>]*>\s*bea<\/textarea/);
  });
});
