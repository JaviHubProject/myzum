import { firstLine, repoFacts, repoSignal } from '@myzum/shared';
import type { RepoFacts, RepoSignal } from '@myzum/shared';
import { at, isId } from './json.ts';

/**
 * Extractores de webhooks (ADR 0011): copian a un objeto pequeño solo las rutas de la lista blanca.
 * El resto del aviso de GitHub no se mira, no se guarda y no sale en ningún registro.
 */

const line = (value: unknown, max: number): string | undefined =>
  (typeof value === 'string' && firstLine(value, max)) || undefined;

/** Avisos a los que se hace caso. Los demás se rechazan sin leer su contenido. */
export const REPO_EVENTS = [
  'workflow_run',
  'workflow_job',
  'check_suite',
  'code_scanning_alert',
  'dependabot_alert',
  'repository',
] as const;
type RepoEvent = (typeof REPO_EVENTS)[number];
export const isRepoEvent = (name: string): name is RepoEvent =>
  (REPO_EVENTS as readonly string[]).includes(name);

export interface FromRepo {
  /** Id de GitHub de la persona dueña del repo. Viene firmado: decide a qué página va. */
  ownerId: number;
  installationId: number;
  repo: RepoFacts;
  /** El repo ya no existe o es de otro. `ownerId` es entonces quien lo tenía. */
  gone: boolean;
  signal: RepoSignal | null;
  /** Lo ha provocado alguien con permiso en el repo, no un desconocido desde una copia. */
  own: boolean;
}

const CONCLUSIONS: Readonly<Record<string, RepoSignal['status']>> = {
  success: 'success',
  failure: 'failure',
  timed_out: 'failure',
  startup_failure: 'failure',
  cancelled: 'cancelled',
  stale: 'cancelled',
  neutral: 'neutral',
  skipped: 'neutral',
  action_required: 'neutral',
};
const pick = <T>(map: Readonly<Record<string, T>>, key: unknown): T | undefined =>
  typeof key === 'string' && Object.hasOwn(map, key) ? map[key] : undefined;

/**
 * Lo que solo puede lanzar quien tiene permiso en el repo. En los demás (un comentario, una
 * incidencia) `actor` es un desconocido.
 */
const TRUSTED_TRIGGERS: ReadonlySet<unknown> = new Set([
  'push',
  'pull_request',
  'schedule',
  'workflow_dispatch',
  'release',
  'merge_group',
]);
/**
 * Integración continua y despliegues de fuera de GitHub. Lista cerrada: un análisis de seguridad
 * también llega como `check_suite`, y su resultado no se cuenta sin permiso.
 */
const CI_APPS: ReadonlySet<unknown> = new Set([
  'circleci-checks',
  'travis-ci',
  'azure-pipelines',
  'buildkite',
  'cloudflare-workers-and-pages',
  'netlify',
  'vercel',
  'render',
]);

const RUN_ACTIONS = { requested: 'queued', in_progress: 'in_progress' } as const;
const ALERT_ACTIONS: Readonly<Record<string, 'opened' | 'resolved'>> = {
  created: 'opened',
  reopened: 'opened',
  reopened_by_user: 'opened',
  reintroduced: 'opened',
  auto_reopened: 'opened',
  fixed: 'resolved',
  closed_by_user: 'resolved',
  dismissed: 'resolved',
  auto_dismissed: 'resolved',
};

/** Un PR desde una copia ajena, un comentario o una incidencia: los provoca cualquiera. */
function isOwn(event: RepoEvent, body: unknown): boolean {
  if (event === 'workflow_run') {
    const run = at(body, 'workflow_run');
    return (
      at(run, 'head_repository', 'id') === at(body, 'repository', 'id') &&
      TRUSTED_TRIGGERS.has(at(run, 'event'))
    );
  }
  // No dice quién lo ha lanzado: la página solo lo admite si conoce su ejecución (ADR 0049).
  if (event === 'workflow_job') return false;
  // GitHub deja la rama vacía cuando viene de una copia.
  return event !== 'check_suite' || typeof at(body, 'check_suite', 'head_branch') === 'string';
}

/** Lo que cuenta cada aviso, sin validar. `undefined` si no interesa. */
function read(event: RepoEvent, body: unknown): Record<string, unknown> | undefined {
  const action = at(body, 'action');
  const time = (value: unknown) => (typeof value === 'string' ? Date.parse(value) : NaN);
  if (event === 'workflow_run') {
    const run = at(body, 'workflow_run');
    const status =
      action === 'completed'
        ? pick(CONCLUSIONS, at(run, 'conclusion'))
        : pick<RepoSignal['status']>(RUN_ACTIONS, action);
    if (!status) return undefined;
    // Un PR desde una copia ajena lo escribe un desconocido, también el nombre del workflow: de él
    // solo se cuenta si ha ido bien o mal.
    const own = isOwn(event, body);
    return {
      key: `run-${String(at(run, 'id'))}-${String(at(run, 'run_attempt'))}-${status}`,
      kind: 'ci.run',
      status,
      occurredAt: time(at(run, 'updated_at')),
      ...(own && {
        ref: line(at(run, 'head_branch'), 255),
        sha: at(run, 'head_sha'),
        message: line(at(run, 'head_commit', 'message'), 200),
        actor: login(at(run, 'actor')),
        // `run.name` puede ser el título de la ejecución, que escribe quien la lanza.
        workflow: line(at(body, 'workflow', 'name'), 100),
      }),
    };
  }
  if (event === 'workflow_job') {
    const job = at(body, 'workflow_job');
    // En cola aún no pasa nada: sería un aviso más por trabajo para no contar nada.
    const done = action === 'completed';
    const status = done
      ? pick(CONCLUSIONS, at(job, 'conclusion'))
      : action === 'in_progress'
        ? 'in_progress'
        : undefined;
    if (!status) return undefined;
    return {
      key: `job-${String(at(job, 'id'))}-${status}`,
      kind: 'ci.job',
      status,
      occurredAt: time(at(job, done ? 'completed_at' : 'started_at')),
      run: at(job, 'run_id'),
      job: line(at(job, 'name'), 100),
    };
  }
  if (event === 'check_suite') {
    const suite = at(body, 'check_suite');
    const status = action === 'completed' && pick(CONCLUSIONS, at(suite, 'conclusion'));
    if (!status || !CI_APPS.has(at(suite, 'app', 'slug'))) return undefined;
    return {
      key: `suite-${String(at(suite, 'id'))}-${status}`,
      kind: 'ci.check',
      status,
      occurredAt: time(at(suite, 'updated_at')),
    };
  }
  if (event === 'repository') return undefined;
  const alert = at(body, 'alert');
  const status = pick(ALERT_ACTIONS, action);
  const when = time(at(alert, 'updated_at') ?? at(alert, 'created_at'));
  if (!status || Number.isNaN(when)) return undefined;
  const code = event === 'code_scanning_alert';
  const ids = [at(body, 'repository', 'id'), at(alert, 'number')].map(String);
  return {
    key: `${code ? 'code' : 'dep'}-${ids.join('-')}-${status[0]}-${Math.floor(when / 1000).toString(36)}`,
    kind: 'security.alert',
    status,
    occurredAt: when,
    severity:
      at(
        alert,
        code ? 'rule' : 'security_advisory',
        code ? 'security_severity_level' : 'severity',
      ) ?? undefined,
  };
}

/** Las Apps firman como `nombre[bot]`, que no es un login que se pueda enseñar. */
function login(actor: unknown): string | undefined {
  const name = at(actor, 'login');
  return typeof name === 'string' && /^[A-Za-z0-9-]{1,39}$/.test(name) ? name : undefined;
}

/** `null`: no tiene la forma esperada, o no es el repo de una persona. */
export function fromRepo(event: RepoEvent, body: unknown): FromRepo | null {
  const raw = at(body, 'repository');
  const repo = repoFacts.safeParse({
    id: at(raw, 'id'),
    name: at(raw, 'name'),
    private: at(raw, 'private'),
  });
  const ownerId = at(raw, 'owner', 'id');
  const installationId = at(body, 'installation', 'id');
  if (!repo.success || !isId(ownerId) || !isId(installationId)) return null;
  const fields = read(event, body);
  const signal = fields && repoSignal.safeParse(fields);
  if (signal && !signal.success) return null;
  const action = event === 'repository' && at(body, 'action');
  // Al cambiar de manos, `owner` ya es el nuevo: hay que olvidarlo en la página del anterior.
  const before = at(body, 'changes', 'owner', 'from', 'user', 'id');
  const moved = action === 'transferred' && isId(before);
  if (!moved && at(raw, 'owner', 'type') !== 'User') return null;
  return {
    ownerId: moved ? before : ownerId,
    installationId,
    repo: repo.data,
    gone: moved || action === 'deleted',
    signal: signal?.data ?? null,
    own: isOwn(event, body),
  };
}

/** Repos por instalación que se apuntan: una lista más larga no cabe en un desplegable. */
export const MAX_REPOS = 300;

export interface FromInstallation {
  ownerId: number;
  installationId: number;
  /** Se ha quitado o suspendido la App: se olvida todo lo suyo. */
  gone: boolean;
  added: RepoFacts[];
  removed: number[];
}

/** Instalar la App, quitarla o cambiar los repos que puede ver. */
export function fromInstallation(body: unknown): FromInstallation | null {
  const account = at(body, 'installation', 'account');
  const [ownerId, installationId] = [at(account, 'id'), at(body, 'installation', 'id')];
  if (!isId(ownerId) || !isId(installationId) || at(account, 'type') !== 'User') return null;
  const list = (key: string): unknown[] => {
    const value = at(body, key);
    return Array.isArray(value) ? value : [];
  };
  const action = at(body, 'action');
  return {
    ownerId,
    installationId,
    gone: action === 'deleted' || action === 'suspend',
    added: [...list('repositories'), ...list('repositories_added')]
      .slice(0, MAX_REPOS)
      .flatMap((r) => {
        const facts = repoFacts.safeParse({
          id: at(r, 'id'),
          name: at(r, 'name'),
          private: at(r, 'private'),
        });
        return facts.success ? [facts.data] : [];
      }),
    removed: list('repositories_removed')
      .map((r) => at(r, 'id'))
      .filter(isId),
  };
}
