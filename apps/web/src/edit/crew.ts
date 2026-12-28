import type { CrewKey, Project } from '@myzum/shared';
import { h } from '../dom.ts';
import { hireCrew } from './draft.ts';
import { button, textField, twice } from './fields.ts';
import type { Desk } from './panels.ts';

/** Las llaves con las que un equipo de agentes cuenta qué hace. */
export interface CrewDesk {
  /** `null` si no se han podido cargar. */
  readonly keys: readonly CrewKey[] | null;
  add: (projectId: string, hash: string) => void;
  drop: (id: string) => void;
}

/** Los agentes de IA de verdad de un edificio (ADR 0045): quién los representa y qué llaves valen. */
export function crewPanel(d: Desk, p: Project): HTMLElement[] {
  const t = d.s.crew;
  if (!d.crew) return [];
  const { keys } = d.crew;
  const mine = (keys ?? []).filter((k) => k.projectId === p.id);
  const hired = (p.agents ?? []).filter((a) => a.crew);
  let hash = '';
  return [
    h('h3', {}, t.title),
    h('p', { class: 'hint' }, t.hint),
    hired.length
      ? h('p', {}, t.hired(hired.map((a) => a.name)))
      : button(t.hire, () => {
          d.rebuild(() => hireCrew(p, t.names));
          d.say(t.hiredNow);
        }),
    ...(d.slug === null
      ? [h('p', { class: 'hint' }, t.saveFirst)]
      : [
          h('p', { class: 'hint' }, t.order),
          h(
            'p',
            { class: 'made' },
            h('code', {}, `node .claude/hooks/equipo.ts conectar ${location.origin}/p/${d.slug}`),
          ),
          textField(d.form, {
            label: t.print,
            hint: t.printHint,
            max: 64,
            value: '',
            onInput: (v) => (hash = v.trim().toLowerCase()),
          }),
          button(t.connect, () => {
            if (!/^[0-9a-f]{64}$/.test(hash)) return d.say(t.wrong);
            d.crew?.add(p.id, hash);
          }),
          keys === null ? h('p', {}, t.failed) : null,
          mine.length
            ? h(
                'ul',
                { class: 'guests', role: 'list' },
                ...mine.map((k) =>
                  h(
                    'li',
                    {},
                    h('span', {}, t.key),
                    h('small', {}, new Date(k.createdAt).toLocaleString(d.locale)),
                    twice(t.drop, t.sure, () => d.crew?.drop(k.id)),
                  ),
                ),
              )
            : null,
        ]),
  ].filter((x) => x !== null);
}
