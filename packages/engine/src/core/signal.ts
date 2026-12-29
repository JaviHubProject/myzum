import type { RoomKind, Stage, VisitorEvent } from '@myzum/shared';

/**
 * Señal que entiende la oficina, independiente del modo. Se obtiene de un evento real
 * (completo o seguro) o del simulador; la oficina no sabe ni le importa de dónde viene.
 */
export type SignalCategory = 'build' | 'test' | 'deploy' | 'release' | 'security' | 'work';
export type SignalOutcome = 'running' | 'ok' | 'fail';

export interface OfficeSignal {
  projectId: string;
  category: SignalCategory;
  outcome: SignalOutcome;
  /** Qué parte del camino es, si se sabe (ADR 0048). */
  stage?: Stage | undefined;
}

/** Un análisis de seguridad en marcha no es una alerta: es un paso más. */
const stageCategory = (stage: Stage | undefined): SignalCategory | undefined =>
  stage === 'test' || stage === 'deploy' ? stage : undefined;

/** En qué sala pasa cada cosa: la primera que tenga esa oficina. */
const PLACES: Record<Stage | SignalCategory, readonly RoomKind[]> = {
  build: ['cicd', 'infra', 'backend', 'frontend'],
  test: ['testing', 'cicd', 'frontend', 'backend'],
  scan: ['security', 'cicd', 'backend', 'frontend'],
  deploy: ['infra', 'cicd', 'backend', 'frontend'],
  docs: ['docs', 'cicd', 'frontend', 'backend'],
  upkeep: ['infra', 'cicd', 'backend', 'frontend'],
  release: ['reception', 'infra', 'cicd'],
  security: ['security', 'auth', 'backend', 'frontend'],
  work: ['frontend', 'backend'],
};
/** La sala de esa etapa, o cualquiera si la oficina no tiene ninguna de las suyas. */
export function placeOf(
  { stage, category }: Pick<OfficeSignal, 'stage' | 'category'>,
  rooms: readonly { id: string; kind: RoomKind }[],
): string | null {
  const kinds = PLACES[stage ?? category];
  const found = kinds.flatMap((kind) => rooms.find((r) => r.kind === kind) ?? [])[0];
  return (found ?? rooms[0])?.id ?? null;
}

/** Convierte un evento de visitante (modo completo o seguro) en señal de oficina. */
export function signalFromVisitorEvent(ev: VisitorEvent): OfficeSignal {
  if (ev.mode === 'safe') {
    const category: Record<typeof ev.action, SignalCategory> = {
      building: 'build',
      testing: 'test',
      deploying: 'deploy',
      releasing: 'release',
      working: 'work',
    };
    return { projectId: ev.projectId, category: category[ev.action], outcome: ev.outcome };
  }
  const category: Record<typeof ev.kind, SignalCategory> = {
    'ci.run': 'build',
    'ci.job': 'build',
    'ci.check': 'test',
    deploy: 'deploy',
    'release.published': 'release',
    'security.alert': 'security',
    'manual.status': 'work',
  };
  const outcome: Record<typeof ev.status, SignalOutcome> = {
    queued: 'running',
    in_progress: 'running',
    success: 'ok',
    neutral: 'ok',
    cancelled: 'ok',
    resolved: 'ok',
    failure: 'fail',
    opened: 'fail',
  };
  const step = stageCategory(ev.stage) ?? category[ev.kind];
  return {
    projectId: ev.projectId,
    category: step,
    outcome: outcome[ev.status],
    ...(ev.stage && { stage: ev.stage }),
  };
}
