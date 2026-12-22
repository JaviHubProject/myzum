/** Trae las mejoras de Myzum ya fusionadas y comprobadas, y las pone en tu web (ADR 0033). */
import { Note, release, run } from './release.ts';
import type { Approved, Run } from './release.ts';

/** Lo que tiene que haber pasado en GitHub para el commit exacto que se va a ejecutar aquí. */
export const NEEDED = [
  'Lint, tipos, tests y licencias de assets',
  'gitleaks',
  'zizmor (seguridad de los workflows)',
  'Analizar (javascript-typescript)',
  'Analizar (actions)',
] as const;

interface CheckRun {
  name: string;
  status: string;
  conclusion: string | null;
  app: { slug: string } | null;
}

/** Qué dice la CI de un commit. Lo que no se conoce no es un "sí". */
export function verdict(runs: readonly CheckRun[]): 'green' | 'pending' | 'red' {
  const ours = runs.filter((r) => r.app?.slug === 'github-actions');
  const bad = ['failure', 'cancelled', 'timed_out', 'action_required', 'startup_failure'];
  if (runs.some((r) => r.conclusion !== null && bad.includes(r.conclusion))) return 'red';
  const passed = (name: string) => {
    const same = ours.filter((r) => r.name === name);
    return same.length > 0 && same.every((r) => r.conclusion === 'success');
  };
  return NEEDED.every(passed) ? 'green' : 'pending';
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
): Promise<'green' | 'pending' | 'red'> {
  const ask = async (path: string): Promise<unknown> => {
    const res = await get(`https://api.github.com/repos/${repo}/commits/${commit}${path}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'myzum' },
      redirect: 'error',
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`GitHub responde ${res.status}`);
    return res.json();
  };
  const detail = (await ask('')) as { commit?: { verification?: { verified?: boolean } } };
  // GitHub firma lo que se fusiona desde un PR. Un push directo no llevaría su firma.
  if (detail.commit?.verification?.verified !== true) return 'red';
  const { check_runs } = (await ask('/check-runs?per_page=100')) as { check_runs?: CheckRun[] };
  return verdict(check_runs ?? []);
}

export type Outcome =
  | { did: 'nothing' }
  /** Código nuevo ya instalado: hay que volver a arrancar con él. */
  | { did: 'updated'; commit: string; published: boolean }
  | { did: 'waiting' | 'stopped' | 'failed'; why: string };

/** Intentos con el mismo commit antes de dejarlo hasta que haya otro. */
const MOST_TRIES = 3;

export interface UpdateOptions {
  approved: Approved;
  exec?: Run;
  ask?: typeof askGitHub;
  state?: string;
}

/**
 * Una comprobación. Si algo no cuadra (otra rama, cambios sin guardar, una CI que no está en verde),
 * no toca nada y dice por qué.
 */
export async function update(o: UpdateOptions): Promise<Outcome> {
  const { approved, exec = run, ask = askGitHub } = o;
  const [live, tries] = [new Note('version', o.state), new Note('intentos', o.state)];
  const git = async (...args: string[]) => (await exec('git', args, 2)).trim();

  await git('fetch', '--quiet', '--no-tags', 'origin', 'main');
  const [head, next] = [await git('rev-parse', 'HEAD'), await git('rev-parse', 'FETCH_HEAD')];
  if (!/^[0-9a-f]{40}$/.test(next)) return { did: 'stopped', why: 'git no da una versión' };
  if (head === next && live.read() === next) return { did: 'nothing' };

  const [failed = '', count = '0'] = tries.read().split(' ');
  if (failed === next && Number(count) >= MOST_TRIES) {
    return { did: 'stopped', why: 'la última versión ha fallado varias veces' };
  }
  if ((await git('rev-parse', '--abbrev-ref', 'HEAD')) !== 'main') {
    return { did: 'stopped', why: 'la copia de este equipo no está en main' };
  }
  if (await git('status', '--porcelain', '--untracked-files=no')) {
    return { did: 'stopped', why: 'hay cambios sin guardar en el código de este equipo' };
  }
  const repo = repoOf(await git('remote', 'get-url', 'origin'));
  if (!repo) return { did: 'stopped', why: 'el origen no es un repositorio de GitHub' };
  const ci = await ask(repo, next);
  if (ci === 'pending') return { did: 'waiting', why: 'la CI aún no ha terminado' };
  if (ci === 'red') return { did: 'stopped', why: 'la última versión no ha pasado la CI' };

  tries.write(`${next} ${failed === next ? Number(count) + 1 : 1}`);
  try {
    const changed = await git('diff', '--name-only', head, next);
    // El commit exacto que se ha comprobado, y solo hacia delante.
    await git('merge', '--ff-only', '--quiet', next);
    await exec('pnpm', ['install', '--frozen-lockfile']);
    if (/^(?:packages\/engine\/presets|tools\/assets)\//m.test(changed)) {
      await exec('pnpm', ['assets:build']);
    }
    await exec('pnpm', ['build:web']);
    const published = await release(approved.files(), exec);
    live.write(next);
    return { did: 'updated', commit: next, published };
  } catch (error) {
    return { did: 'failed', why: error instanceof Error ? error.message : 'error desconocido' };
  }
}
