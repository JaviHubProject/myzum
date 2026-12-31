import type { Project } from '@myzum/shared';
import { h } from '../dom.ts';
import { AI } from './ai-strings.ts';
import { heldBack } from './draft.ts';
import { button, textField } from './fields.ts';
import type { Desk } from './panels.ts';
import { applyPlan, planPrompt, readPlan } from './plan.ts';

/** La pantalla de la IA con la que se trabaja en un proyecto (ADR 0051). */
export function aiPanel(d: Desk, p: Project): HTMLElement[] {
  const t = AI[d.locale];
  const office = () => d.go({ at: 'project', id: p.id, tab: 'people' });
  const secret = p.sources.some((s) => s.connector === 'github' && s.repoVisibility === 'private');
  const message = planPrompt(p.name, secret || heldBack(p));
  const take = (text: string) => {
    if (!text.trim()) return;
    const plan = readPlan(text);
    // Aún puede estar escribiendo: solo se dice que no vale si ya parecía acabado.
    if (!plan) return text.includes('}') ? d.say(t.wrong) : undefined;
    d.rebuild(() => applyPlan(p, plan, d.s.buildings.fresh));
    office();
    d.say(t.done(plan.rooms.length, plan.team.length));
  };
  return [
    button(t.back, office, 'back'),
    h('h3', {}, t.title),
    h('p', { class: 'hint' }, t.hint),
    h('h3', {}, t.ask),
    h('p', { class: 'hint' }, t.askHint),
    button(
      t.copy,
      () =>
        void navigator.clipboard.writeText(message).then(
          () => d.say(t.copied),
          () => d.say(t.copyFailed),
        ),
      'main build',
    ),
    h('details', { class: 'ask' }, h('summary', {}, t.see), h('pre', {}, message)),
    textField(d.form, {
      label: t.answer,
      hint: t.answerHint,
      max: 40_000,
      area: true,
      value: '',
      onInput: take,
    }),
  ];
}
