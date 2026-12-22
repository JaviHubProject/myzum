import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { Approved, release } from '../src/release.ts';
import type { Run } from '../src/release.ts';
import { unitOf } from '../src/unit.ts';
import { askGitHub, NEEDED, repoOf, update, verdict } from '../src/updates.ts';

const base = mkdtempSync(join(tmpdir(), 'myzum-auto-'));
afterAll(() => rmSync(base, { recursive: true, force: true }));
let n = 0;
let dir = '';
beforeEach(() => mkdirSync((dir = join(base, String(n++)))));

const green = NEEDED.map((name) => ({
  name,
  status: 'completed',
  conclusion: 'success' as string | null,
  app: { slug: 'github-actions' },
}));

describe('lo dado por bueno', () => {
  it('se publica lo aprobado, no lo que se está editando', () => {
    const approved = new Approved(join(dir, 'estado'));
    const file = join(dir, 'ada.myzum.yaml');
    const pdf = join(dir, 'ada.cv.pdf');
    expect(approved.files()).toEqual([]);
    expect(approved.matches(file)).toBe(false);
    writeFileSync(file, 'uno');
    writeFileSync(pdf, 'PDF');
    approved.add(file);
    expect(approved.matches(file)).toBe(true);
    writeFileSync(file, 'dos');
    expect(approved.matches(file)).toBe(false);
    expect(approved.files().map((f) => readFileSync(f, 'utf8'))).toEqual(['uno']);
    // Quitar el PDF también es un cambio, y al aprobarlo deja de salir.
    writeFileSync(file, 'uno');
    rmSync(pdf);
    expect(approved.matches(file)).toBe(false);
    approved.add(file);
    expect(existsSync(join(approved.dir, 'ada.cv.pdf'))).toBe(false);
  });

  it('una página que se quita deja de publicarse', () => {
    const approved = new Approved(join(dir, 'estado'));
    const files = ['a', 'b'].map((x) => join(dir, `${x}.myzum.yaml`));
    for (const f of files) writeFileSync(f, 'x');
    approved.set(files);
    expect(approved.files()).toHaveLength(2);
    approved.set(files.slice(1));
    expect(approved.files()).toEqual([join(approved.dir, 'b.myzum.yaml')]);
  });

  it('si construir falla, no se despliega; y sin nada aprobado no se hace nada', async () => {
    const seen: string[] = [];
    const exec: Run = (_c, args) => {
      seen.push(String(args[0]).split('/').pop() ?? '');
      return Promise.reject(new Error('no'));
    };
    expect(await release([], exec)).toBe(false);
    await expect(release(['x'], exec)).rejects.toThrow();
    expect(seen).toEqual(['build.ts']);
  });
});

describe('qué se acepta de GitHub', () => {
  it('solo verde si todo lo necesario ha pasado, y lo ha dicho GitHub Actions', () => {
    expect(verdict(green)).toBe('green');
    expect(verdict([])).toBe('pending');
    for (let i = 0; i < green.length; i++) {
      expect(verdict(green.filter((_, k) => k !== i))).toBe('pending');
      const other = (over: object) => green.map((r, k) => (k === i ? { ...r, ...over } : r));
      expect(verdict(other({ conclusion: null }))).toBe('pending');
      expect(verdict(other({ conclusion: 'skipped' }))).toBe('pending');
      expect(verdict(other({ conclusion: 'failure' }))).toBe('red');
      expect(verdict(other({ app: { slug: 'otra-app' } }))).toBe('pending');
    }
    const extra = { ...green[0]!, name: 'Otra', conclusion: 'failure' };
    expect(verdict([...green, extra])).toBe('red');
  });

  it('un commit sin la firma de GitHub no entra, aunque su CI esté en verde', async () => {
    const reply = (verified: unknown) =>
      ((url: string) =>
        Promise.resolve(
          Response.json(
            url.endsWith('/check-runs?per_page=100')
              ? { check_runs: green }
              : { commit: { verification: { verified } } },
          ),
        )) as unknown as typeof fetch;
    expect(await askGitHub('a/b', 'c', reply(true))).toBe('green');
    expect(await askGitHub('a/b', 'c', reply(false))).toBe('red');
    expect(await askGitHub('a/b', 'c', reply(undefined))).toBe('red');
    const down = (() => Promise.resolve(new Response('', { status: 500 }))) as typeof fetch;
    await expect(askGitHub('a/b', 'c', down)).rejects.toThrow('500');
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

  /** Un origen con un commit, su copia y lo que se ejecuta en ella. */
  function stage(fail: (command: string) => boolean = () => false) {
    const [origin, copy] = [join(dir, 'origen'), join(dir, 'copia')];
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
    git(dir, 'clone', '-q', origin, copy);
    const ran: string[] = [];
    const exec: Run = (command, args) => {
      if (command === 'git') {
        if (args[0] === 'remote') return Promise.resolve('https://github.com/a/b.git');
        return Promise.resolve(git(copy, ...args));
      }
      const what = command === 'pnpm' ? String(args[0]) : String(args[0]).split('/').pop()!;
      ran.push(what);
      return fail(what) ? Promise.reject(new Error(`${what} ha fallado`)) : Promise.resolve('');
    };
    const approved = new Approved(join(dir, 'estado'));
    const page = join(dir, 'ada.myzum.yaml');
    writeFileSync(page, 'x');
    approved.add(page);
    const asked: string[] = [];
    let ci: 'green' | 'pending' | 'red' = 'green';
    const go = () =>
      update({
        approved,
        exec,
        state: join(dir, 'estado'),
        ask: (_repo, sha) => {
          asked.push(sha);
          return Promise.resolve(ci);
        },
      });
    const head = () => git(copy, 'rev-parse', 'HEAD');
    return { commit, copy, ran, asked, go, head, ci: (next: typeof ci) => (ci = next) };
  }

  it('trae lo nuevo, lo instala y publica; y después no hace nada', async () => {
    const s = stage();
    const next = s.commit('dos');
    expect(await s.go()).toEqual({ did: 'updated', commit: next, published: true });
    expect(s.head()).toBe(next);
    expect(s.asked).toEqual([next]);
    expect(s.ran).toEqual(['install', 'build:web', 'build.ts', 'deploy.ts']);
    expect(await s.go()).toEqual({ did: 'nothing' });
    expect(s.ran).toHaveLength(4);
  });

  it('vuelve a preparar los modelos solo si han cambiado', async () => {
    const s = stage();
    s.commit('packages/engine/presets/x.json');
    await s.go();
    expect(s.ran).toContain('assets:build');
  });

  it('sin la CI en verde no se ejecuta ni una línea nueva', async () => {
    const s = stage();
    const before = s.head();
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

  it('no toca una copia en otra rama, con cambios o con commits propios', async () => {
    const s = stage();
    s.commit('dos');
    writeFileSync(join(s.copy, 'uno'), 'mío');
    expect(await s.go()).toMatchObject({ did: 'stopped' });
    git(s.copy, 'commit', '-qam', 'mío');
    const mine = s.head();
    expect(await s.go()).toMatchObject({ did: 'failed' });
    expect(s.head()).toBe(mine);
    git(s.copy, 'switch', '-qc', 'otra');
    expect(await s.go()).toMatchObject({ did: 'stopped' });
    expect(s.ran).toEqual([]);
  });

  it('si falla al publicar lo intenta tres veces, y con otra versión vuelve a empezar', async () => {
    let broken = true;
    const s = stage((what) => broken && what === 'deploy.ts');
    s.commit('dos');
    for (let i = 0; i < 3; i++) expect(await s.go()).toMatchObject({ did: 'failed' });
    expect(await s.go()).toMatchObject({ did: 'stopped' });
    expect(s.ran.filter((x) => x === 'deploy.ts')).toHaveLength(3);
    broken = false;
    const next = s.commit('tres');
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
