import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Note, release, runIn, samePage, settled, Shelf } from '../src/release.ts';
import type { Page, Run } from '../src/release.ts';
import { unitOf } from '../src/unit.ts';
import { askGitHub, NEEDED, repoOf, update, verdict } from '../src/updates.ts';
import type { Verdict } from '../src/updates.ts';

const base = mkdtempSync(join(tmpdir(), 'myzum-auto-'));
afterAll(() => rmSync(base, { recursive: true, force: true }));
let n = 0;
let dir = '';
beforeEach(() => mkdirSync((dir = join(base, String(n++)))));

const SHA = 'a'.repeat(40);
const green = NEEDED.map((path) => ({
  path: path as string,
  event: 'push',
  head_branch: 'main',
  head_sha: SHA,
  status: 'completed',
  conclusion: 'success' as string | null,
}));

describe('páginas guardadas', () => {
  const page = (name: string, yaml: string, pdf: string | null = null): Page => ({
    name: `${name}.myzum.yaml`,
    yaml: Buffer.from(yaml),
    pdf: pdf === null ? null : Buffer.from(pdf),
  });

  it('se guardan enteras, en bytes, y lo que ya no está desaparece', () => {
    const shelf = new Shelf('x', join(dir, 'estado'));
    expect(shelf.files()).toEqual([]);
    shelf.set([page('ada', 'uno', 'PDF'), page('eva', 'dos')]);
    expect(shelf.pages().map((p) => [p.name, p.yaml.toString(), p.pdf?.toString()])).toEqual([
      ['ada.myzum.yaml', 'uno', 'PDF'],
      ['eva.myzum.yaml', 'dos', undefined],
    ]);
    shelf.set([page('ada', 'uno')]);
    expect(shelf.pages()).toHaveLength(1);
    expect(shelf.pages()[0]!.pdf).toBeNull();
    // Nada a medias: ni carpetas de trabajo, ni permisos para otros usuarios.
    expect(readdirSync(join(dir, 'estado'))).toEqual(['x']);
    expect(statSync(shelf.files()[0]!).mode & 0o077).toBe(0);
    expect(statSync(shelf.dir).mode & 0o077).toBe(0);
    shelf.clear();
    expect(shelf.files()).toEqual([]);
  });

  it('cambiar solo el PDF ya es otra página', () => {
    expect(samePage(page('a', 'x', 'p'), page('a', 'x', 'p'))).toBe(true);
    expect(samePage(page('a', 'x', 'p'), page('a', 'x', 'q'))).toBe(false);
    expect(samePage(page('a', 'x', 'p'), page('a', 'x'))).toBe(false);
    expect(samePage(page('a', 'x'), page('a', 'y'))).toBe(false);
    expect(samePage(undefined, undefined)).toBe(false);
  });

  it('si construir falla, no se despliega; y sin nada que publicar no se hace nada', async () => {
    const seen: string[] = [];
    const exec: Run = (_c, args) => {
      seen.push(String(args[0]).split('/').pop() ?? '');
      return Promise.reject(new Error('no'));
    };
    expect(await release([], exec)).toBe(false);
    await expect(release(['x'], exec)).rejects.toThrow();
    expect(seen).toEqual(['build.ts']);
  });

  it('lo que se cuelga se corta, con todo lo que haya abierto', async () => {
    const started = Date.now();
    // El padre acaba, pero un hijo suyo se queda con la salida abierta.
    const hang = runIn(dir)('sh', ['-c', 'sleep 30 & echo $! > hijo; wait'], 0.01);
    await expect(hang).rejects.toThrow('demasiado');
    expect(Date.now() - started).toBeLessThan(5000);
    const child = Number(readFileSync(join(dir, 'hijo'), 'utf8'));
    await expect.poll(() => existsSync(`/proc/${child}/cwd`)).toBe(false);
  });
});

describe('qué se acepta de GitHub', () => {
  it('solo verde si los dos workflows han pasado en main, para ese commit', () => {
    expect(verdict(green, SHA)).toBe('green');
    expect(verdict([], SHA)).toBe('pending');
    for (let i = 0; i < green.length; i++) {
      const other = (over: object) => green.map((r, k) => (k === i ? { ...r, ...over } : r));
      const say = (over: object) => verdict(other(over), SHA);
      expect(
        verdict(
          green.filter((_, k) => k !== i),
          SHA,
        ),
      ).toBe('pending');
      expect(say({ status: 'in_progress', conclusion: null })).toBe('pending');
      expect(say({ conclusion: 'failure' })).toBe('red');
      expect(say({ conclusion: 'cancelled' })).toBe('red');
      expect(say({ conclusion: 'skipped' })).toBe('red');
      // Lo que ha pasado en un PR, en otra rama o en otro commit no vale.
      expect(say({ event: 'pull_request' })).toBe('pending');
      expect(say({ head_branch: 'otra' })).toBe('pending');
      expect(say({ head_sha: 'b'.repeat(40) })).toBe('pending');
      expect(say({ path: '.github/workflows/otro.yml' })).toBe('pending');
    }
  });

  it('el commit tiene que ser main según GitHub, y fusionado y firmado allí', async () => {
    const tip = (over: object = {}) => ({
      sha: SHA,
      committer: { login: 'web-flow' },
      commit: { verification: { verified: true } },
      ...over,
    });
    const asked: string[] = [];
    const reply = (commit: object) =>
      ((url: string) => {
        asked.push(url);
        const runs = url.includes('/actions/runs?');
        return Promise.resolve(Response.json(runs ? { workflow_runs: green } : { commit }));
      }) as unknown as typeof fetch;
    expect(await askGitHub('a/b', SHA, reply(tip()))).toBe('green');
    expect(asked[0]).toBe('https://api.github.com/repos/a/b/branches/main');
    expect(asked[1]).toContain(`head_sha=${SHA}&event=push&branch=main`);
    expect(await askGitHub('a/b', SHA, reply(tip({ sha: 'b'.repeat(40) })))).toBe('pending');
    expect(await askGitHub('a/b', SHA, reply(tip({ committer: { login: 'otro' } })))).toBe('red');
    expect(await askGitHub('a/b', SHA, reply(tip({ committer: null })))).toBe('red');
    expect(await askGitHub('a/b', SHA, reply(tip({ commit: {} })))).toBe('red');
    expect(await askGitHub('a/b', SHA, reply({}))).toBe('pending');
    const down = (() => Promise.resolve(new Response('', { status: 500 }))) as typeof fetch;
    await expect(askGitHub('a/b', SHA, down)).rejects.toThrow('500');
  });

  it('solo se habla con un repositorio de GitHub', () => {
    expect(repoOf('https://github.com/JaviHubProject/myzum.git\n')).toBe('JaviHubProject/myzum');
    expect(repoOf('git@github.com:a/b')).toBe('a/b');
    for (const bad of [
      'https://github.com.malo.example/a/b',
      'https://malo.example/a/b',
      'https://github.com/a/b/c',
      'https://x@github.com/a/b',
      '',
    ]) {
      expect(repoOf(bad), bad).toBeNull();
    }
  });
});

describe('actualización, con repositorios de git de verdad', () => {
  const git = (cwd: string, ...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
      cwd,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();

  /** Un origen, la copia del servicio y lo que se ejecuta en ella. */
  function stage(fail: (command: string) => boolean = () => false) {
    const [origin, copy, state] = ['origen', 'copia', 'estado'].map((x) => join(dir, x)) as [
      string,
      string,
      string,
    ];
    mkdirSync(origin);
    git(origin, 'init', '-q', '-b', 'main');
    const commit = (name: string) => {
      mkdirSync(join(origin, name, '..'), { recursive: true });
      writeFileSync(join(origin, name), String(Math.random()));
      git(origin, 'add', '-A');
      git(origin, 'commit', '-qm', name);
      return git(origin, 'rev-parse', 'HEAD');
    };
    commit('uno');
    mkdirSync(copy);
    git(copy, 'init', '-q');
    git(copy, 'remote', 'add', 'origin', origin);
    const ran: string[] = [];
    const exec: Run = (command, args) => {
      if (command === 'git') {
        try {
          return Promise.resolve(git(copy, ...args));
        } catch (error) {
          return Promise.reject(error instanceof Error ? error : new Error('git'));
        }
      }
      const what = command === 'pnpm' ? String(args[0]) : String(args[0]).split('/').pop()!;
      ran.push(what);
      return fail(what) ? Promise.reject(new Error(`${what} ha fallado`)) : Promise.resolve('');
    };
    const published = new Shelf('publicado', state);
    published.set([{ name: 'ada.myzum.yaml', yaml: Buffer.from('x'), pdf: null }]);
    const asked: string[] = [];
    let ci: Verdict = 'green';
    let clock = 0;
    const go = () =>
      update({
        repo: 'a/b',
        published,
        exec,
        state,
        now: () => clock,
        ask: (_repo, sha) => {
          asked.push(sha);
          return Promise.resolve(ci);
        },
      });
    const head = () => git(copy, 'rev-parse', 'HEAD');
    return {
      ready: () => new Note('compilada', state).read(),
      origin,
      copy,
      commit,
      ran,
      asked,
      go,
      head,
      ci: (next: Verdict) => (ci = next),
      later: (minutes: number) => (clock += minutes * 60_000),
    };
  }
  it('si falla la compilación, lo que hay no se da por bueno para nadie', async () => {
    let broken = false;
    const s = stage((what) => broken && what === 'build:web');
    await s.go();
    broken = true;
    s.later(61);
    s.commit('dos');
    await expect(s.go()).rejects.toThrow('build:web');
    expect(s.ready()).toBe('a medias');
  });

  const STEPS = ['install', 'build:web', 'build.ts', 'deploy.ts'];

  it('la primera vez lo prepara todo; después, solo lo nuevo; y si no hay nada, nada', async () => {
    const s = stage();
    const first = git(s.origin, 'rev-parse', 'HEAD');
    expect(await s.go()).toEqual({ did: 'updated', commit: first, published: true });
    expect(s.ran).toEqual(['install', 'assets:build', ...STEPS.slice(1)]);
    expect(await s.go()).toEqual({ did: 'nothing' });
    s.ran.length = 0;
    s.later(61);
    const next = s.commit('dos');
    expect(await s.go()).toEqual({ did: 'updated', commit: next, published: true });
    expect(s.head()).toBe(next);
    expect(s.ran).toEqual(STEPS);
    s.later(61);
    s.commit('packages/engine/presets/x.json');
    await s.go();
    expect(s.ran).toContain('assets:build');
  });

  it('varias mejoras seguidas se ponen de una vez, no una compilación por cada una', async () => {
    const s = stage();
    await s.go();
    s.ran.length = 0;
    s.commit('dos');
    s.later(59);
    expect(await s.go()).toMatchObject({ did: 'waiting' });
    const next = s.commit('tres');
    expect(s.ran).toEqual([]);
    s.later(1);
    expect(await s.go()).toMatchObject({ did: 'updated', commit: next });
    expect(s.ran).toEqual(STEPS);
  });

  it('lo que no cambia la web no compila nada, pero sigue pasando por la CI', async () => {
    const s = stage();
    await s.go();
    s.ran.length = 0;
    s.commit('docs/hitos/x.md');
    const next = s.commit('apps/web/test/x.test.ts');
    s.ci('red');
    expect(await s.go()).toMatchObject({ did: 'stopped' });
    s.ci('green');
    expect(await s.go()).toEqual({ did: 'nothing' });
    expect([s.head(), s.ran, s.ready()]).toEqual([next, [], next]);
    // Mezclado con algo que sí la cambia, se compila.
    s.later(61);
    s.commit('README.md');
    s.commit('apps/web/src/README.md');
    expect(await s.go()).toMatchObject({ did: 'updated' });
  });

  it('una etiqueta llamada "main" no cuela código sin fusionar', async () => {
    const s = stage();
    const good = git(s.origin, 'rev-parse', 'HEAD');
    git(s.origin, 'switch', '-qc', 'pr');
    const evil = s.commit('malo');
    git(s.origin, 'switch', '-q', 'main');
    git(s.origin, 'tag', 'main', evil);
    await s.go();
    expect(s.asked).toEqual([good]);
    expect(s.head()).toBe(good);
  });

  it('sin la CI en verde no se ejecuta ni una línea nueva', async () => {
    const s = stage();
    await s.go();
    const before = s.head();
    s.ran.length = 0;
    s.later(61);
    s.commit('dos');
    for (const [answer, did] of [
      ['pending', 'waiting'],
      ['red', 'stopped'],
    ] as const) {
      s.ci(answer);
      expect(await s.go()).toMatchObject({ did });
    }
    expect(s.head()).toBe(before);
    expect(s.ran).toEqual([]);
  });

  it('si alguien reescribe main, no se sigue', async () => {
    const s = stage();
    await s.go();
    const before = s.head();
    git(s.origin, 'commit', '-q', '--amend', '-m', 'otra historia');
    expect(await s.go()).toMatchObject({ did: 'stopped' });
    expect(s.head()).toBe(before);
  });

  it('un cambio a medias en su copia no estorba: es solo suya', async () => {
    const s = stage();
    await s.go();
    writeFileSync(join(s.copy, 'uno'), 'roto');
    s.later(61);
    const next = s.commit('uno');
    expect(await s.go()).toMatchObject({ did: 'updated', commit: next });
    expect(git(s.copy, 'status', '--porcelain')).toBe('');
  });

  it('si su copia se borra, la vuelve a preparar aunque no haya nada nuevo', async () => {
    const s = stage();
    await s.go();
    rmSync(join(s.copy, '.git'), { recursive: true });
    git(s.copy, 'init', '-q');
    git(s.copy, 'remote', 'add', 'origin', s.origin);
    s.ran.length = 0;
    expect(await s.go()).toMatchObject({ did: 'updated' });
    expect(s.ran).toContain('assets:build');
  });

  it('tras un fallo espera cada vez más, rehace los modelos y no lo da por bueno', async () => {
    let broken = false;
    const s = stage((what) => broken && what === 'deploy.ts');
    await s.go();
    broken = true;
    s.later(61);
    const second = s.commit('dos');
    await expect(s.go()).rejects.toThrow('deploy.ts');
    // Lo que falla es el sitio personal: la web compilada es la buena, y la plataforma puede salir.
    expect(s.ready()).toBe(second);
    expect(await s.go()).toMatchObject({ did: 'waiting' });
    s.later(6);
    s.ran.length = 0;
    await expect(s.go()).rejects.toThrow('deploy.ts');
    expect(s.ran).toContain('assets:build');
    s.later(6);
    expect(await s.go()).toMatchObject({ did: 'waiting' });
    s.later(5);
    broken = false;
    expect(await s.go()).toMatchObject({ did: 'updated' });
    // Una versión nueva no espera por los fallos de la anterior.
    broken = true;
    s.later(61);
    const third = s.commit('tres');
    await expect(s.go()).rejects.toThrow();
    expect(s.ready()).toBe(third);
    broken = false;
    s.later(61);
    const next = s.commit('cuatro');
    expect(await s.go()).toMatchObject({ did: 'updated', commit: next });
  });
});

describe('servicio', () => {
  const good = {
    user: 'ada',
    root: '/home/ada/myzum/',
    node: '/usr/bin/node',
    path: '/usr/local/bin:/usr/bin::.:/mnt/c/Program Files/x',
    file: '/home/ada/myzum/local/ada.myzum.yaml',
  };

  it('arranca como el usuario, no como root, y sin carpetas raras en el PATH', () => {
    const unit = unitOf(good) ?? '';
    expect(unit).toContain('\nUser=ada\n');
    expect(unit).toContain('\nEnvironment=PATH=/usr/local/bin:/usr/bin\n');
    expect(unit).toContain('\nNoNewPrivileges=yes\n');
  });

  it('nada de lo que recibe puede añadir otra orden', () => {
    for (const bad of ['x\nExecStartPre=/bin/sh', 'a b', '%h', '$HOME', '"', '']) {
      expect(unitOf({ ...good, user: bad }), bad).toBeNull();
      expect(unitOf({ ...good, file: bad }), bad).toBeNull();
      expect(unitOf({ ...good, node: bad }), bad).toBeNull();
    }
  });
});

describe('antes de reiniciarse', () => {
  it('termina lo que ya estaba en la cola y lo que se pide mientras tanto', async () => {
    let queue = Promise.resolve();
    const line = (job: () => Promise<void>) => (queue = queue.then(job));
    const done: string[] = [];
    let busy = true;
    const slow = (name: string) => async () => {
      await new Promise((next) => setTimeout(next, 10));
      done.push(name);
    };
    void line(slow('una'));
    const left = settled(line, () => busy, 1).then(() => done.push('fuera'));
    void line(slow('otra')).then(() => (busy = false));
    await left;
    expect(done).toEqual(['una', 'otra', 'fuera']);
  });
});

describe('ejecutar algo', () => {
  it('le da lo que necesita por su entrada, y solo devuelve lo que imprime', async () => {
    const run = runIn(base);
    expect(await run('sh', ['-c', 'cat; echo aviso >&2'], 1, 'CANARY')).toBe('CANARY');
    // Sin nada que darle, la entrada está cerrada: no se queda esperando.
    expect(await run('cat', [], 0.1)).toBe('');
    await expect(run('sh', ['-c', 'echo por qué >&2; exit 1'])).rejects.toThrow('por qué');
  });
});
