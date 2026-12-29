import { fullVisitorEvent, HOUR_MS, safeVisitorEvent, SECURITY_EVENT_KINDS } from '@myzum/shared';
import type {
  EventKind,
  EventStatus,
  FullVisitorEvent,
  GenericAction,
  MyzumEvent,
  PageConfig,
  RepoFacts,
  RepoSignal,
  SafeVisitorEvent,
  Source,
  Stage,
} from '@myzum/shared';
import { tellsReal } from './public-page.ts';
import { stageOf } from './stage.ts';

type Project = PageConfig['projects'][number];
type GithubSource = Extract<Source, { connector: 'github' }>;

/**
 * Orígenes de los que un proyecto puede contar algo: el proyecto se publica, enseña lo real y, si el repo es privado
 * de verdad, su dueño lo ha permitido a propósito (T16).
 */
export function sourceOf(
  project: Project,
  repo: Pick<RepoFacts, 'id' | 'private'>,
): GithubSource | null {
  if (!tellsReal(project)) return null;
  const source = project.sources.find(
    (s): s is GithubSource => s.connector === 'github' && s.repoId === repo.id,
  );
  return source && (!repo.private || source.privateOptIn) ? source : null;
}

/**
 * De seguridad no se cuenta ni que existe una alerta mientras el dueño no lo active. Un workflow que
 * analiza la seguridad tampoco: que falle uno que se llama «CodeQL» ya lo dice todo (ADR 0048).
 */
const mayTell = (
  { kind, workflow, job }: Pick<MyzumEvent, 'kind' | 'workflow' | 'job'>,
  { display }: GithubSource,
) =>
  // Los trabajos piden los dos permisos: si se viesen todos menos los de seguridad, el que falta diría
  // por descarte que es el que ha fallado (ADR 0049).
  (kind !== 'ci.job' || (display.branches && display.securityDetails)) &&
  (display.securityDetails ||
    !(SECURITY_EVENT_KINDS.has(kind) || stageOf(kind, workflow, job) === 'scan'));

/** Qué clase de paso es sale del nombre del workflow, así que va con su permiso. */
const staged = (stage: Stage | undefined, { display }: GithubSource): { stage?: Stage } =>
  stage && display.branches ? { stage } : {};

type Told = Pick<MyzumEvent, 'ref' | 'sha' | 'workflow' | 'job' | 'message' | 'actor' | 'severity'>;

/** Los datos sensibles, uno a uno, y solo los que el dueño ha activado. */
function told(e: Told, { display }: GithubSource): Told {
  return {
    ...(display.branches && e.ref !== undefined && { ref: e.ref }),
    ...(display.branches && e.sha !== undefined && { sha: e.sha }),
    ...(display.branches && e.workflow !== undefined && { workflow: e.workflow }),
    ...(display.branches && e.job !== undefined && { job: e.job }),
    ...(display.commitMessages && e.message !== undefined && { message: e.message }),
    ...(display.authors && e.actor !== undefined && { actor: e.actor }),
    ...(display.securityDetails && e.severity !== undefined && { severity: e.severity }),
  };
}

/**
 * El evento tal como se guarda (ADR 0003): lo que el dueño no ha activado no llega a escribirse. Si
 * lo activa después, no aparece lo de antes.
 */
export function eventFor(
  project: Project,
  source: GithubSource,
  signal: RepoSignal,
  now: number,
): MyzumEvent | null {
  const release =
    source.releaseWorkflow !== undefined && signal.workflow === source.releaseWorkflow;
  const kind = release && signal.kind === 'ci.run' ? 'release.published' : signal.kind;
  if (!mayTell({ ...signal, kind }, source)) return null;
  return {
    id: signal.key,
    projectId: project.id,
    connector: 'github',
    kind,
    status: signal.status,
    // Un reloj adelantado no puede dejar un evento por encima de los siguientes.
    occurredAt: Math.min(signal.occurredAt, now),
    receivedAt: now,
    ...staged(stageOf(kind, signal.workflow, signal.job), source),
    ...told(signal, source),
  };
}

/** Un evento guardado, sin lo que el dueño ha dejado de enseñar desde entonces. */
export function scrub(e: MyzumEvent, source: GithubSource): MyzumEvent | null {
  if (!mayTell(e, source)) return null;
  return {
    id: e.id,
    projectId: e.projectId,
    connector: e.connector,
    kind: e.kind,
    status: e.status,
    occurredAt: e.occurredAt,
    receivedAt: e.receivedAt,
    ...staged(e.stage, source),
    ...told(e, source),
  };
}

/** Modo completo (ADR 0002): objeto nuevo, campo a campo, y solo con lo que hoy está activado. */
export function toFull(e: MyzumEvent, source: GithubSource): FullVisitorEvent | null {
  if (!mayTell(e, source)) return null;
  return checked(
    fullVisitorEvent.safeParse({
      mode: 'full',
      projectId: e.projectId,
      kind: e.kind,
      status: e.status,
      at: e.occurredAt,
      ...staged(e.stage, source),
      ...told(e, source),
    }),
  );
}

const ACTIONS: Readonly<Record<EventKind, GenericAction | null>> = {
  'ci.run': 'building',
  // Cuántos trabajos hay y cuándo acaba cada uno es más de lo que cuenta el modo seguro.
  'ci.job': null,
  'ci.check': 'testing',
  deploy: 'deploying',
  'release.published': 'releasing',
  'manual.status': 'working',
  'security.alert': null,
};
const OUTCOMES: Readonly<Record<EventStatus, SafeVisitorEvent['outcome']>> = {
  queued: 'running',
  in_progress: 'running',
  success: 'ok',
  neutral: 'ok',
  cancelled: 'ok',
  resolved: 'ok',
  failure: 'fail',
  opened: 'fail',
};

export const roundedHour = (at: number): number => at - (at % HOUR_MS);

/** Modo seguro: una acción genérica, cómo ha ido y la hora redondeada. Nada de seguridad. */
export function toSafe(e: MyzumEvent): SafeVisitorEvent | null {
  const action = ACTIONS[e.kind];
  if (!action) return null;
  return checked(
    safeVisitorEvent.safeParse({
      mode: 'safe',
      projectId: e.projectId,
      action,
      outcome: OUTCOMES[e.status],
      at: roundedHour(e.occurredAt),
    }),
  );
}

type Parsed<T> = { success: true; data: T } | { success: false };
function checked<T>(result: Parsed<T>): T | null {
  if (result.success) return result.data;
  console.error('event_projection_invalid', {});
  return null;
}
