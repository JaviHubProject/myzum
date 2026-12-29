import type { SignalCategory, SignalOutcome } from '@myzum/engine';
import type { Stage } from '@myzum/shared';
import type { Entry } from './activity.ts';

/** Un paso del camino de un cambio: un workflow, un despliegue, una versión. */
export interface Step {
  /** Nombre del workflow, si su dueño lo enseña. */
  name?: string;
  category: SignalCategory;
  stage?: Stage;
  outcome: SignalOutcome;
  at: number;
  /** Sus trabajos, si se saben (ADR 0049). */
  jobs?: Step[];
}
export interface Change {
  title?: string;
  ref?: string;
  actor?: string;
  /** Cuándo se supo de él por última vez. */
  at: number;
  /** En el orden en que empezaron. */
  steps: Step[];
}

/** Sin saber de qué commit es cada aviso, los que llegan seguidos son del mismo cambio. */
const APART_MS = 20 * 60_000;
export const MOST_CHANGES = 3;

/**
 * El camino de los últimos cambios (ADR 0048), a partir de los avisos: `log` va del más nuevo al más
 * antiguo. `invented`: el simulador no cuenta cómo acaba cada paso, y se entiende que bien. Las alertas
 * no son de ningún cambio, y las tareas de mantenimiento de los robots, tampoco.
 */
export function changesOf(log: readonly Entry[], invented = false): Change[] {
  const changes: (Change & { sha?: string | undefined })[] = [];
  for (const e of [...log].reverse()) {
    if (e.category === 'security' || e.category === 'work' || e.stage === 'upkeep') continue;
    const last = changes.at(-1);
    let change = e.sha
      ? changes.find((c) => c.sha === e.sha)
      : last && !last.sha && e.at - last.at < APART_MS && !finished(last, e) && !another(last, e)
        ? last
        : undefined;
    if (!change) {
      change = { at: e.at, steps: [], ...(e.sha && { sha: e.sha }) };
      changes.push(change);
    }
    change.at = Math.max(change.at, e.at);
    if (e.message) change.title ??= e.message;
    if (e.ref) change.ref ??= e.ref;
    if (e.actor) change.actor ??= e.actor;
    if (e.job) {
      // Va dentro de su workflow. Si de él no ha llegado nada, no se sabe cómo va: no se inventa.
      const whole = change.steps.find((s) => s.name === e.workflow);
      if (whole) put((whole.jobs ??= []), e, e.job);
    } else put(change.steps, e, e.workflow);
    if (invented && e.outcome !== 'fail') {
      for (const s of change.steps) {
        if (s.outcome === 'running' && !sameStep(s, e)) s.outcome = 'ok';
      }
    }
  }
  return changes
    .sort((a, b) => b.at - a.at)
    .slice(0, MOST_CHANGES)
    .map(({ sha: _sha, ...change }) => change);
}

function put(steps: Step[], e: Entry, name: string | undefined): void {
  const known = steps.find(
    (s) => s.name === name && (e.job || (s.category === e.category && s.stage === e.stage)),
  );
  if (known) [known.outcome, known.at] = [e.outcome, e.at];
  else {
    const { category, outcome, at, stage } = e;
    steps.push({ category, outcome, at, ...(name && { name }), ...(stage && { stage }) });
  }
}

/** Lo que de verdad pasa en una sala: los trabajos de un paso o, si no se saben, el paso entero. */
export const partsOfStep = (step: Step): readonly Step[] =>
  step.jobs?.length ? step.jobs : [step];

const sameStep = (s: Step, e: Entry) =>
  s.name === e.workflow && s.category === e.category && s.stage === e.stage;
/** De otra persona o con otro mensaje: lo que le pase no es cosa del anterior. */
const another = (c: Change, e: Entry) =>
  Boolean(
    (e.message && c.title && e.message !== c.title) || (e.actor && c.actor && e.actor !== c.actor),
  );
/** Vuelve a empezar algo que ya había terminado: es otro cambio. */
const finished = (c: Change, e: Entry) =>
  e.outcome === 'running' &&
  c.steps.some((s) => sameStep(s, e) && s.outcome !== 'running') &&
  c.steps.every((s) => s.outcome !== 'running');
