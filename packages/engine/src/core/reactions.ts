import type { AgentRole, VisitorEvent } from '@myzum/shared';
import { PRIORITY } from './agent.ts';
import type { Task } from './agent.ts';
import type { PresetDef } from './preset.ts';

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

/** Efectos de escena: el render (engine/three) los traduce a luces, LEDs y animaciones. */
export type Effect =
  | { type: 'racks'; state: 'busy' | 'ok' | 'fail' }
  | { type: 'belt'; running: boolean }
  | { type: 'alarm'; on: boolean };

export interface AgentOrder {
  agentId: string;
  tasks: Task[];
  priority: number;
}

export interface Reaction {
  orders: AgentOrder[];
  effects: Effect[];
  /** Clave de i18n para el registro de eventos visible (`log.<categoría>.<resultado>`). */
  logKey: string;
}

const agentsWith = (preset: PresetDef, roles: AgentRole[]) =>
  preset.agents.filter((a) => roles.includes(a.role)).map((a) => a.id);

/** Reglas de reacción. Pura: misma señal y mismo preset ⇒ misma reacción. */
export function react(signal: OfficeSignal, preset: PresetDef): Reaction {
  const { category, outcome } = signal;
  const logKey = `log.${category}.${outcome}`;
  const orders: AgentOrder[] = [];
  const effects: Effect[] = [];
  /** Cada uno a su puesto, el tiempo que dure la tarea. */
  const goWork = (ids: string[], run: boolean, seconds: number, priority: number) => {
    for (const agentId of ids) {
      const seat = preset.agents.find((a) => a.id === agentId)?.seat;
      const target = preset.seats.find((s) => s.id === seat)?.at;
      if (!target) continue;
      orders.push({
        agentId,
        priority,
        tasks: [{ target, run, activity: { kind: 'sit', seconds } }],
      });
    }
  };
  const emote = (ids: string[], mood: 'yes' | 'no') => {
    for (const agentId of ids) {
      orders.push({
        agentId,
        priority: PRIORITY.event,
        tasks: [{ activity: { kind: 'emote', mood, seconds: 2.5 } }],
      });
    }
  };

  switch (category) {
    case 'build':
    case 'test':
    case 'deploy':
      if (outcome === 'running') {
        effects.push({ type: 'belt', running: true }, { type: 'racks', state: 'busy' });
        // Mientras dura, cada uno en su mesa. Lo que acabe antes les deja libres.
        goWork(agentsWith(preset, ['devops', 'backend', 'frontend']), false, 90, PRIORITY.event);
      } else if (outcome === 'ok') {
        effects.push({ type: 'belt', running: false }, { type: 'racks', state: 'ok' });
        emote(agentsWith(preset, ['devops', 'backend']), 'yes');
      } else {
        effects.push({ type: 'belt', running: false }, { type: 'racks', state: 'fail' });
        goWork(agentsWith(preset, ['devops']), true, 30, PRIORITY.urgent);
        goWork(agentsWith(preset, ['backend']), false, 25, PRIORITY.event);
      }
      break;
    case 'release':
      if (outcome === 'ok')
        emote(
          preset.agents.map((a) => a.id),
          'yes',
        );
      else if (outcome === 'fail') emote(agentsWith(preset, ['devops']), 'no');
      else goWork(agentsWith(preset, ['devops']), false, 40, PRIORITY.event);
      break;
    case 'security':
      if (outcome === 'fail') {
        effects.push({ type: 'alarm', on: true });
        goWork(agentsWith(preset, ['security']), true, 45, PRIORITY.urgent);
      } else {
        effects.push({ type: 'alarm', on: false });
        emote(agentsWith(preset, ['security']), 'yes');
      }
      break;
    case 'work':
      goWork(agentsWith(preset, ['frontend']), false, 30, PRIORITY.event);
      break;
  }
  return { orders, effects, logKey };
}
