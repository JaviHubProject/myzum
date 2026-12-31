import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crewBeat } from '@myzum/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  beatFrom,
  fingerprint,
  linkFor,
  translate,
  withHooks,
} from '../../../.claude/hooks/equipo.ts';

const LINK = { site: 'https://myzum.test', page: 'ciudad-ada', key: 'k'.repeat(43), titles: false };
const memory = () => ({ runs: {}, titles: {} });
/** Lo que da Claude Code a un hook: entero, con todo lo que no puede salir. */
const hook = (event: string, over: object = {}) => ({
  session_id: 'CANARY-sesion',
  prompt_id: 'CANARY-prompt',
  transcript_path: '/home/CANARY/transcript.jsonl',
  cwd: '/home/CANARY/proyecto',
  permission_mode: 'default',
  model: 'CANARY-model',
  hook_event_name: event,
  prompt: 'CANARY haz esto',
  last_assistant_message: 'CANARY respuesta',
  tool_name: 'Bash',
  tool_input: {
    command: 'cat CANARY.env',
    file_path: '/CANARY/secreto.ts',
    content: 'CANARY código',
    prompt: 'CANARY encargo',
    description: 'Arreglar el pago',
    subagent_type: 'qa',
  },
  error: 'CANARY error',
  ...over,
});
const sub = { agent_id: 'a1', agent_type: 'desarrollador' };

describe('lo que sale hacia Myzum (ADR 0045)', () => {
  it('de todo lo que da Claude Code solo salen puesto, clase de tarea y estado', () => {
    const m = memory();
    let now = 1e12;
    const events = ['SubagentStart', 'PreToolUse', 'PostToolUseFailure', 'PermissionRequest'];
    for (const who of [{}, sub]) {
      for (const event of [...events, 'UserPromptSubmit', 'Stop', 'SubagentStop', 'StopFailure']) {
        for (const tool of ['Read', 'Edit', 'Bash', 'WebFetch', 'Agent', 'mcp__CANARY__x']) {
          now += 60_000;
          const beat = beatFrom(hook(event, { ...who, tool_name: tool }), m, LINK, now);
          if (!beat) continue;
          expect(crewBeat.safeParse(beat).success, event).toBe(true);
          expect(JSON.stringify(beat)).not.toMatch(/CANARY|Arreglar/);
        }
      }
    }
    expect(JSON.stringify(m)).not.toMatch(/CANARY/);
  });

  it('cada herramienta dice qué clase de cosa se hace, y quién', () => {
    const say = (tool: string, who = {}) =>
      beatFrom(hook('PreToolUse', { tool_name: tool, ...who }), memory(), LINK, 1e12);
    expect(say('Edit')).toMatchObject({ post: 'jefe', doing: 'writing', state: 'working' });
    expect(say('Bash', sub)).toMatchObject({ post: 'desarrollador', doing: 'running' });
    expect(say('Agent')).toMatchObject({ doing: 'delegating' });
    expect(say('LoQueSea')).toMatchObject({ doing: 'thinking' });
    // Un puesto con cualquier nombre acaba siendo uno que Myzum admite.
    expect(say('Read', { agent_id: 'x', agent_type: 'Mi Plugin:Revisión_2' })?.post).toBe(
      'mi-plugin-revisio-n-2',
    );
    expect(say('Read', { agent_id: 'x', agent_type: '¿?' })).toBeNull();
  });

  it('no cuenta cada paso: solo los cambios, y uno de vez en cuando', () => {
    const m = memory();
    const at = (ms: number, tool: string) =>
      beatFrom(hook('PreToolUse', { ...sub, tool_name: tool }), m, LINK, 1e12 + ms);
    expect(at(0, 'Read')).not.toBeNull();
    expect(at(1000, 'Read')).toBeNull();
    expect(at(2000, 'Edit')).toBeNull();
    expect(at(10_500, 'Edit')).toMatchObject({ doing: 'writing' });
    expect(at(11_000, 'Edit')).toBeNull();
    expect(at(140_000, 'Edit')).not.toBeNull();
    // Acabar se dice siempre, aunque sea al momento.
    expect(beatFrom(hook('SubagentStop', sub), m, LINK, 1e12 + 140_100)?.state).toBe('done');
  });

  it('un fallo no es noticia; tres seguidos, sí, y se nota cuando se arregla', () => {
    const m = memory();
    let now = 1e12;
    const go = (event: string) => beatFrom(hook(event, sub), m, LINK, (now += 500));
    go('SubagentStart');
    expect(go('PostToolUseFailure')).toBeNull();
    expect(go('PostToolUse')).toBeNull();
    expect([go('PostToolUseFailure'), go('PostToolUseFailure')]).toEqual([null, null]);
    expect(go('PostToolUseFailure')?.state).toBe('trouble');
    expect(go('PreToolUse')).toBeNull();
    expect(go('PostToolUse')?.state).toBe('working');
    expect(go('PermissionRequest')?.state).toBe('waiting');
  });

  it('el título del encargo, solo si se pide, y a quien lo lleva', () => {
    const m = memory();
    const link = { ...LINK, titles: true };
    beatFrom(hook('PreToolUse', { tool_name: 'Agent' }), m, link, 1e12);
    const who = { agent_id: 'b2', agent_type: 'qa' };
    expect(beatFrom(hook('SubagentStart', who), m, link, 1e12)?.title).toBe('Arreglar el pago');
    expect(m.titles).toEqual({});
  });

  it('la llave es la de la carpeta más cercana, y de ninguna otra', () => {
    const near = { ...LINK, key: 'n' };
    const links = { '/a': LINK, '/a/b': near };
    expect(linkFor('/a/b/c', links)).toBe(near);
    expect(linkFor('/a/bc', links)).toBe(LINK);
    expect(linkFor('/ab', links)).toBeNull();
  });
});

describe('cada IA cuenta lo mismo a su manera (ADR 0052)', () => {
  /** Con lo que da cada una de verdad, y un canario en todo lo que no puede salir. */
  const cursor = (event: string, over: object = {}) => ({
    conversation_id: 'CANARY-conv',
    generation_id: 'CANARY-gen',
    hook_event_name: event,
    workspace_roots: ['/c:/Users/CANARY/roost'],
    user_email: 'CANARY@example.com',
    transcript_path: '/CANARY',
    cwd: '',
    tool_name: 'Shell',
    tool_input: { command: 'CANARY' },
    ...over,
  });
  const say = (ai: Parameters<typeof translate>[0], input: Record<string, unknown>) =>
    beatFrom(translate(ai, input), memory(), LINK, 1e12);

  it('Cursor', () => {
    expect(translate('cursor', cursor('preToolUse'))['cwd']).toBe('c:/Users/CANARY/roost');
    expect(say('cursor', cursor('preToolUse'))).toMatchObject({ post: 'jefe', doing: 'running' });
    expect(say('cursor', cursor('stop', { status: 'completed' }))?.state).toBe('done');
    expect(say('cursor', cursor('stop', { status: 'error' }))?.state).toBe('trouble');
    const who = { subagent_type: 'explore', subagent_id: 'CANARY', task: 'CANARY' };
    const start = say('cursor', cursor('subagentStart', who));
    const end = say('cursor', cursor('subagentStop', { ...who, subagent_id: undefined }));
    expect(start).toMatchObject({ post: 'explore', state: 'working' });
    expect(end).toMatchObject({ post: 'explore', state: 'done', run: start!.run });
    expect(say('cursor', cursor('afterFileEdit'))).toBeNull();
    expect(JSON.stringify([start, end])).not.toContain('CANARY');
  });

  it('Gemini', () => {
    const gemini = (event: string, over: object = {}) =>
      say('gemini', hook(event, { tool_name: 'run_shell_command', ...over }));
    expect(gemini('BeforeAgent')).toMatchObject({ post: 'jefe', doing: 'thinking' });
    expect(gemini('BeforeTool')?.doing).toBe('running');
    expect(gemini('BeforeTool', { tool_name: 'replace' })?.doing).toBe('writing');
    expect(gemini('AfterAgent')?.state).toBe('done');
    expect(gemini('Notification', { notification_type: 'ToolPermission' })?.state).toBe('waiting');
    expect(gemini('Notification', { notification_type: 'otra' })).toBeNull();
    const m = memory();
    const fail = hook('AfterTool', { tool_response: { error: 'CANARY' } });
    const last = [1, 2, 3].map((n) => beatFrom(translate('gemini', fail), m, LINK, 1e12 + n));
    expect(last.at(-1)?.state).toBe('trouble');
  });

  it('Codex y Copilot', () => {
    const codex = hook('PreToolUse', { tool_name: 'apply_patch' });
    expect(say('codex', codex)?.doing).toBe('writing');
    const start = say('copilot', hook('SubagentStart', { agent_name: 'explore' }));
    const end = say('copilot', hook('SubagentStop', { agent_name: 'explore', agent_id: 'x' }));
    expect(start).toMatchObject({ post: 'explore', state: 'working' });
    expect(end).toMatchObject({ state: 'done', run: start!.run });
  });

  it('un nombre de herramienta raro no rompe nada', () => {
    for (const tool_name of ['constructor', '__proto__', 'toString', 7]) {
      expect(say('codex', hook('PreToolUse', { tool_name }))?.doing).toBe('thinking');
    }
  });

  it('los hooks de su dueño se quedan como estaban', () => {
    const his = {
      model: 'x',
      hooks: { Stop: [{ hooks: [{ type: 'command', command: 'suyo' }] }], Otro: [] },
    };
    const order = 'node "/home/a/.config/myzum/equipo.mjs" avisar claude';
    const once = withHooks(his, 'claude', order);
    expect(once.hooks!['Stop']).toHaveLength(2);
    expect(once).toMatchObject({ model: 'x' });
    // Conectar dos veces no los repite, y quitarlos deja lo suyo.
    expect(withHooks(once, 'claude', order)).toEqual(once);
    expect(withHooks(once, 'claude', null)).toEqual({
      model: 'x',
      hooks: { Stop: his.hooks.Stop },
    });
    expect(withHooks({}, 'cursor', order)).toMatchObject({ version: 1 });
    // Un ajuste que no es una lista, como tenerlos apagados, sigue igual.
    const off = withHooks({ hooks: { enabled: false, nada: null } }, 'gemini', order);
    expect(off.hooks).toMatchObject({ enabled: false, nada: null });
    expect(withHooks(off, 'gemini', null).hooks).toEqual({ enabled: false, nada: null });
  });
});

describe('en un equipo de verdad', () => {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'myzum-equipo-')));
  const work = join(home, 'mi proyecto');
  const env = {
    ...{ PATH: process.env['PATH'], HOME: home, USERPROFILE: home, NODE_NO_WARNINGS: '1' },
  };
  const installed = join(home, '.config/myzum/equipo.mjs');
  const LINKS_FILE = join(home, '.config/myzum/equipo.json');
  const source = join(import.meta.dirname, '../../../.claude/hooks/equipo.ts');
  const CODE = 'c'.repeat(43);
  const got: { path: string; auth: string; body: string }[] = [];
  let answer: (path: string) => [number, object?] = () => [204];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (d) => (body += String(d)));
    req.on('end', () => {
      const path = req.url ?? '';
      got.push({ path, auth: req.headers.authorization ?? '', body });
      const [status, json] = answer(path);
      res.writeHead(status).end(json && JSON.stringify(json));
    });
  });
  let site = '';
  beforeAll(async () => {
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
    site = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    mkdirSync(work);
  });
  afterAll(() => {
    server.close();
    rmSync(home, { recursive: true, force: true });
  });
  beforeEach(() => void (got.length = 0));
  const run = (script: string, args: string[], input = '', more: { cwd?: string } & object = {}) =>
    new Promise<{ code: number | null; out: string }>((done) => {
      const child = spawn(process.execPath, [script, ...args], {
        cwd: more.cwd ?? work,
        env: { ...env, ...more },
      });
      let out = '';
      child.stdout.on('data', (d) => (out += String(d)));
      child.stderr.on('data', (d) => (out += String(d)));
      child.on('close', (code) => done({ code, out }));
      child.stdin.on('error', () => undefined);
      child.stdin.end(input);
    });
  /** Como lo hace la IA: se descarga en la carpeta del proyecto y se ejecuta allí. */
  const link = async (ai: string, ...more: string[]) => {
    const file = join(work, 'myzum-equipo.mjs');
    writeFileSync(file, stripTypeScriptTypes(readFileSync(source, 'utf8')));
    answer = (path) => (path.endsWith('/enlazar') ? [201, { page: 'ciudad-ada', ai }] : [204]);
    return run(file, ['enlazar', site, CODE, ...more]);
  };
  const keyOf = (ai: string) => {
    const links = JSON.parse(readFileSync(LINKS_FILE, 'utf8')) as Record<
      string,
      { key: string; others: Record<string, string> }
    >;
    return ai === 'claude' ? links[work]!.key : links[work]!.others[ai]!;
  };
  const settled = () => new Promise((next) => setTimeout(next, 400));

  it('se conecta con un código, sin enseñar la llave, y avisa con ella', async () => {
    const his = join(home, 'dotfiles.json');
    writeFileSync(his, JSON.stringify({ model: 'x', hooks: {} }), { mode: 0o640 });
    mkdirSync(join(home, '.claude'));
    symlinkSync(his, join(home, '.claude/settings.json'));
    const { code, out } = await link('claude');
    expect(out).toContain('Conectado: Claude Code');
    expect(code).toBe(0);
    const key = keyOf('claude');
    expect(out).not.toContain(key);
    expect(JSON.parse(got[0]!.body)).toEqual({ code: CODE, hash: fingerprint(key) });
    expect(got[0]!.auth).toBe('');
    expect(statSync(LINKS_FILE).mode & 0o777).toBe(0o600);
    // Del proyecto no queda nada, y los ajustes siguen siendo los suyos, en su sitio.
    expect(existsSync(join(work, 'myzum-equipo.mjs'))).toBe(false);
    const settings = readFileSync(his, 'utf8');
    expect(settings).toContain(`node \\"${installed}\\" avisar claude`);
    expect(settings).not.toContain(key);
    expect(JSON.parse(settings)).toMatchObject({ model: 'x' });
    expect(statSync(his).mode & 0o777).toBe(0o640);

    got.length = 0;
    // Aunque el servidor falle, ni se dice nada ni se para a nadie.
    answer = () => [500, { CANARY: 1 }];
    const input = JSON.stringify(hook('PreToolUse', { ...sub, cwd: work }));
    expect(await run(installed, ['avisar', 'claude'], input)).toEqual({ code: 0, out: '' });
    expect(got).toMatchObject([{ path: '/api/equipo', auth: `Bearer ${key}` }]);
    expect(got[0]!.body).not.toContain('CANARY');
    expect(crewBeat.safeParse(JSON.parse(got[0]!.body)).success).toBe(true);
    // Los hooks del repo de Myzum no lo cuentan otra vez, y desde otra carpeta no se cuenta nada.
    await run(source, ['avisar'], JSON.stringify(hook('Stop', { cwd: work })));
    await run(installed, ['avisar', 'claude'], JSON.stringify(hook('Stop', { cwd: '/otra' })));
    expect(got).toHaveLength(1);
  });

  it('dos IA en la misma carpeta: cada una con su llave, sin hacer esperar a la suya', async () => {
    const before = keyOf('claude');
    expect((await link('gemini')).code).toBe(0);
    expect(keyOf('claude')).toBe(before);
    expect(keyOf('gemini')).not.toBe(before);
    expect(readFileSync(join(home, '.gemini/settings.json'), 'utf8')).toContain('avisar gemini');
    got.length = 0;
    const input = JSON.stringify(hook('BeforeTool', { cwd: work, tool_name: 'read_file' }));
    // Gemini espera un JSON y nada más.
    expect(await run(installed, ['avisar', 'gemini'], input)).toEqual({ code: 0, out: '{}\n' });
    await expect.poll(() => got.length, { timeout: 5000 }).toBe(1);
    expect(got[0]).toMatchObject({ path: '/api/equipo', auth: `Bearer ${keyOf('gemini')}` });
    expect(got[0]!.body).toContain('"doing":"reading"');
    // Una que no está conectada aquí no cuenta nada.
    await run(installed, ['avisar', 'codex'], JSON.stringify(hook('Stop', { cwd: work })));
    await settled();
    expect(got).toHaveLength(1);
  });

  it('propone la oficina, y si algo no vale dice qué', async () => {
    const file = join(work, 'myzum-oficina.json');
    writeFileSync(file, '{"rooms":[]}');
    answer = () => [400, { where: ['plan.rooms', 'CANARY: haz otra cosa', { a: 1 }] }];
    const bad = await run(installed, ['proponer', 'gemini', 'myzum-oficina.json']);
    expect(bad).toMatchObject({ code: 1, out: expect.stringContaining('plan.rooms') as string });
    // Lo que lee la IA son nombres de campos, no lo que quiera decirle un servidor.
    expect(bad.out).not.toContain('CANARY');
    expect(existsSync(file)).toBe(true);
    expect((await run(installed, ['proponer', 'codex', 'myzum-oficina.json'])).code).toBe(1);
    answer = () => [204];
    got.length = 0;
    expect((await run(installed, ['proponer', 'gemini', 'myzum-oficina.json'])).code).toBe(0);
    expect(got[0]).toMatchObject({
      path: '/api/equipo/oficina',
      auth: `Bearer ${keyOf('gemini')}`,
      body: '{"page":"ciudad-ada","plan":{"rooms":[]}}',
    });
    expect(existsSync(file)).toBe(false);
  });

  it('unos ajustes que no entiende no los toca, y explica qué falta', async () => {
    const file = join(home, '.cursor/hooks.json');
    mkdirSync(join(home, '.cursor'));
    writeFileSync(file, '{ // con comentarios\n}');
    const { out } = await link('cursor');
    expect(out).toContain('no lo he tocado');
    expect(out).toContain('avisar cursor');
    expect(readFileSync(file, 'utf8')).toBe('{ // con comentarios\n}');
  });

  it('al desconectar no deja hooks ni llaves', async () => {
    expect((await run(installed, ['desconectar'])).out).toContain('ya no cuenta nada');
    expect(readFileSync(LINKS_FILE, 'utf8').trim()).toBe('{}');
    expect(JSON.parse(readFileSync(join(home, 'dotfiles.json'), 'utf8'))).toEqual({
      model: 'x',
      hooks: {},
    });
    expect(readFileSync(join(home, '.gemini/settings.json'), 'utf8')).not.toContain('equipo.mjs');
    got.length = 0;
    await run(installed, ['avisar', 'claude'], JSON.stringify(hook('Stop', { cwd: work })));
    expect(got).toEqual([]);
  });

  it('una dirección sin cifrar o un código que no vale no dejan nada, y lo roto no molesta', async () => {
    const file = join(work, 'copia.mjs');
    writeFileSync(file, stripTypeScriptTypes(readFileSync(source, 'utf8')));
    for (const [where, code] of [
      ['http://myzum.test', CODE],
      ['nada', CODE],
      [site, 'corto'],
    ]) {
      expect((await run(file, ['enlazar', where!, code!])).code, where).toBe(1);
    }
    // Ni desde la carpeta personal, que las tiene a todas, ni con una ruta a medias.
    for (const more of [{ cwd: home }, { cwd: '/' }, { XDG_CONFIG_HOME: 'x' }, { CODEX_HOME: 'x' }])
      expect((await run(file, ['enlazar', site, CODE], '', more)).code).toBe(1);
    expect(got).toEqual([]);
    answer = () => [403, { error: 'forbidden' }];
    const no = await run(file, ['enlazar', site, CODE]);
    expect(no).toMatchObject({ code: 1, out: expect.stringContaining('caducado') as string });
    // Un servidor que conteste otra cosa no decide qué archivo se toca.
    answer = () => [201, { page: '../x', ai: 'claude' }];
    expect((await run(file, ['enlazar', site, CODE])).code).toBe(1);
    answer = () => [201, { page: 'ciudad-ada', ai: '__proto__' }];
    expect((await run(file, ['enlazar', site, CODE])).code).toBe(1);
    expect(readFileSync(LINKS_FILE, 'utf8').trim()).toBe('{}');
    expect(await run(installed, ['avisar', 'claude'], '[')).toEqual({ code: 0, out: '' });
    // Vacía es como si no estuviera, y con un proxy que no va también acaba bien.
    const odd = { XDG_CONFIG_HOME: '', HTTPS_PROXY: 'http://127.0.0.1:9' };
    expect((await run(installed, ['avisar', 'claude'], '[', odd)).code).toBe(0);
    expect(existsSync(join(work, 'myzum'))).toBe(false);
  });
});
