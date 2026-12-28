import type { VisitorEvent } from '@myzum/shared';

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
  return { projectId: ev.projectId, category: category[ev.kind], outcome: outcome[ev.status] };
}
