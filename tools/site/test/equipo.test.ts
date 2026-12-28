import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crewBeat } from '@myzum/shared';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { beatFrom, fingerprint, linkFor } from '../../../.claude/hooks/equipo.ts';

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

describe('en un equipo de verdad', () => {
  const home = mkdtempSync(join(tmpdir(), 'myzum-equipo-'));
  const env = { ...process.env, XDG_CONFIG_HOME: home, HTTPS_PROXY: '', HTTP_PROXY: '' };
  const script = join(import.meta.dirname, '../../../.claude/hooks/equipo.ts');
  const run = (...args: string[]) =>
    execFileSync(process.execPath, [script, ...args], { cwd: home, env, encoding: 'utf8' });
  afterAll(() => rmSync(home, { recursive: true, force: true }));
  const got: { auth: string; body: string }[] = [];
  beforeEach(() => void (got.length = 0));
  const notify = (input: object) =>
    new Promise<{ code: number | null; out: string }>((done) => {
      const child = spawn(process.execPath, [script, 'avisar'], { cwd: home, env });
      let out = '';
      child.stdout.on('data', (d) => (out += String(d)));
      child.stderr.on('data', (d) => (out += String(d)));
      child.on('close', (code) => done({ code, out }));
      child.stdin.end(JSON.stringify(input));
    });

  it('la llave no se enseña, se guarda solo para quien la usa, y avisa con ella', async () => {
    const server = createServer((req, res) => {
      let body = '';
      req.on('data', (d) => (body += String(d)));
      req.on('end', () => {
        got.push({ auth: req.headers.authorization ?? '', body });
        res.writeHead(500).end('CANARY');
      });
    });
    await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
    try {
      const said = run(
        'conectar',
        `http://127.0.0.1:${(server.address() as AddressInfo).port}/p/ciudad-ada`,
      );
      const file = join(home, 'myzum/equipo.json');
      const links = JSON.parse(readFileSync(file, 'utf8')) as Record<string, { key: string }>;
      const [link] = Object.values(links);
      expect(said).toContain(fingerprint(link!.key));
      expect(said).not.toContain(link!.key);
      expect(statSync(file).mode & 0o777).toBe(0o600);
      // Aunque el servidor falle, ni se dice nada ni se para a nadie.
      const cwd = Object.keys(links)[0];
      expect(await notify(hook('PreToolUse', { ...sub, cwd }))).toEqual({ code: 0, out: '' });
      expect(got).toHaveLength(1);
      expect(got[0]!.auth).toBe(`Bearer ${link!.key}`);
      expect(got[0]!.body).not.toContain('CANARY');
      expect(crewBeat.safeParse(JSON.parse(got[0]!.body)).success).toBe(true);
      // Desde otra carpeta no se cuenta nada.
      await notify(hook('PreToolUse', { ...sub, cwd: '/otra' }));
      expect(got).toHaveLength(1);
      run('desconectar');
      await notify(hook('SubagentStop', { ...sub, cwd }));
      expect(got).toHaveLength(1);
    } finally {
      server.close();
    }
  });

  it('una dirección sin cifrar no vale, y una entrada rota tampoco molesta', async () => {
    for (const bad of [
      'http://myzum.test/p/ada',
      'https://myzum.test',
      'https://myzum.test/p/../x',
    ]) {
      expect(() => run('conectar', bad), bad).toThrow();
    }
    expect(await notify([])).toEqual({ code: 0, out: '' });
  });
});
