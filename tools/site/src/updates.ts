/** Trae las mejoras de Myzum ya fusionadas y comprobadas, y las pone en tu web (ADR 0033). */
import { Note, release, Shelf, STATE } from './release.ts';
import type { Run } from './release.ts';

/**
 * Los workflows que tienen que haber pasado en `main` para el commit exacto que se va a ejecutar. Por
 * su archivo y por el evento: los de un PR no cuentan, porque su autor puede haberlos cambiado.
 */
export const NEEDED = ['.github/workflows/ci.yml', '.github/workflows/codeql.yml'] as const;

interface WorkflowRun {
  path: string;
  event: string;
  head_branch: string | null;
  head_sha: string;
  status: string | null;
  conclusion: string | null;
}
export type Verdict = 'green' | 'pending' | 'red';

/** Qué dice la CI de un commit. Lo que falta o no se conoce no es un "sí". */
export function verdict(runs: readonly WorkflowRun[], commit: string): Verdict {
  const of = (path: string) =>
    runs.filter(
      (r) =>
        r.path === path && r.event === 'push' && r.head_branch === 'main' && r.head_sha === commit,
    );
  const all = NEEDED.map(of);
  if (all.flat().some((r) => r.status === 'completed' && r.conclusion !== 'success')) return 'red';
  return all.every((same) => same.length > 0 && same.every((r) => r.conclusion === 'success'))
    ? 'green'
    : 'pending';
}

/** `usuario/repo` de una dirección de GitHub, o null si es otra cosa. */
export function repoOf(remote: string): string | null {
  const m = /^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(
    remote.trim(),
  );
  return m?.[1] ?? null;
}

/** Pregunta a la API pública de GitHub, sin credenciales. */
export async function askGitHub(
  repo: string,
  commit: string,
  get: typeof fetch = fetch,
): Promise<Verdict> {
  const ask = async (path: string): Promise<unknown> => {
    const res = await get(`https://api.github.com/repos/${repo}/${path}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'myzum' },
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`GitHub responde ${res.status}`);
    return res.json();
  };
  const { commit: tip } = (await ask('branches/main')) as {
    commit?: {
      sha?: string;
      committer?: { login?: string } | null;
      commit?: { verification?: { verified?: boolean } };
    };
  };
  // Lo que ha dado git tiene que ser lo que GitHub dice que es `main`. Si no, puede que se haya
  // fusionado algo hace un segundo: se vuelve a mirar en la próxima.
  if (tip?.sha !== commit) return 'pending';
  // Fusionado en GitHub y firmado por él. Un push directo no lo estaría.
  const signed = tip.commit?.verification?.verified === true;
  if (!signed || tip.committer?.login !== 'web-flow') return 'red';
  const query = `head_sha=${commit}&event=push&branch=main&per_page=100`;
  const { workflow_runs } = (await ask(`actions/runs?${query}`)) as {
    workflow_runs?: WorkflowRun[];
  };
  return verdict(workflow_runs ?? [], commit);
}

export type Outcome =
  | { did: 'nothing' }
  /** Código nuevo ya instalado: hay que volver a arrancar con él. */
  | { did: 'updated'; commit: string; published: boolean }
  | { did: 'waiting' | 'stopped' | 'failed'; why: string };

export interface UpdateOptions {
  /** `usuario/repo` del que se trae todo. */
  repo: string;
  /** Ejecuta en la copia del código que es solo del servicio. */
  exec: Run;
  published?: Shelf;
  ask?: typeof askGitHub;
  state?: string;
  now?: () => number;
}

/**
 * Cambios que no tocan la web que se publica: con solo estos no se instala ni se compila nada. Lista
 * cerrada: ante la duda, se compila.
 */
const QUIET =
  /^(?:docs\/|prototipos\/|\.claude\/|\.github\/|[^/]+\.md$|(?:apps|packages|tools)\/[^/]+\/(?:test|e2e)\/)/;
/** Entre una compilación y la siguiente. Compilar ocupa el equipo entero unos minutos. */
export const REST_MS = 60 * 60_000;

const REF = 'refs/remotes/origin/main';
/** Tras cada fallo se espera el doble: 5 minutos, 10, 20… hasta 6 horas. */
const patience = (tries: number): number => Math.min(5 * 2 ** (tries - 1), 360) * 60_000;

/**
 * Una comprobación, sobre una copia del código que nadie más toca. Si algo no cuadra no se ejecuta ni
 * una línea nueva, y se dice por qué.
 */
export async function update(o: UpdateOptions): Promise<Outcome> {
  const { exec, ask = askGitHub, state = STATE, now = Date.now } = o;
  const published = o.published ?? new Shelf('publicado', state);
  const [live, trouble] = [new Note('version', state), new Note('fallos', state)];
  // Cuándo se compiló por última vez, y de qué versión es la web que hay compilada.
  const [built, ready] = [new Note('compilado', state), new Note('compilada', state)];
  const git = async (...args: string[]) => (await exec('git', args, 3)).trim();

  // La rama, por su nombre completo: una etiqueta llamada "main" no puede ponerse en su lugar.
  await git('fetch', '--quiet', '--no-tags', '--force', 'origin', `refs/heads/main:${REF}`);
  const next = await git('rev-parse', '--verify', `${REF}^{commit}`);
  // Si su copia no está en la versión apuntada (se ha borrado o tocado), se prepara desde cero.
  const here = await git('rev-parse', '--verify', '--quiet', 'HEAD').catch(() => '');
  const last = live.read() === here ? here : '';
  if (!/^[0-9a-f]{40}$/.test(next)) return { did: 'stopped', why: 'git no da una versión' };
  if (last === next) return { did: 'nothing' };

  const [failed = '', count = '0', until = '0'] = trouble.read().split(' ');
  const tries = failed === next ? Number(count) : 0;
  if (tries > 0 && now() < Number(until)) {
    return { did: 'waiting', why: 'la última versión ha fallado; se volverá a intentar' };
  }
  if (last) {
    const forward = await git('merge-base', '--is-ancestor', last, next).then(
      () => true,
      () => false,
    );
    if (!forward) return { did: 'stopped', why: 'main ya no contiene la versión de ahora' };
  }
  const ci = await ask(o.repo, next);
  if (ci === 'pending') return { did: 'waiting', why: 'la CI aún no ha terminado' };
  if (ci === 'red') return { did: 'stopped', why: 'la última versión no ha pasado la CI' };

  // Se compara con la última que salió bien, no con lo que quedó de un intento a medias.
  const changed = last
    ? await git('diff', '--name-only', '--no-renames', last, next)
    : 'tools/assets/';
  if (last && changed.split('\n').every((path) => QUIET.test(path))) {
    await git('checkout', '--quiet', '--force', '--detach', next);
    live.write(next);
    if (ready.read()) ready.write(next);
    return { did: 'nothing' };
  }
  // Varias mejoras seguidas se ponen de una vez.
  if (last && !tries && built.read() && now() < Number(built.read()) + REST_MS) {
    return { did: 'waiting', why: 'acaba de actualizarse; la siguiente, dentro de un rato' };
  }

  ready.write('a medias');
  trouble.write(`${next} ${tries + 1} ${now() + patience(tries + 1)}`);
  await git('checkout', '--quiet', '--force', '--detach', next);
  await exec('pnpm', ['install', '--frozen-lockfile']);
  if (tries > 0 || /^(?:packages\/engine\/presets|tools\/assets)\//m.test(changed)) {
    await exec('pnpm', ['assets:build']);
  }
  await exec('pnpm', ['build:web']);
  // La plataforma ya puede salir, aunque falle lo que sigue: son dos despliegues distintos.
  ready.write(next);
  built.write(String(now()));
  const out = await release(published.files(), exec);
  live.write(next);
  trouble.write('');
  return { did: 'updated', commit: next, published: out };
}
