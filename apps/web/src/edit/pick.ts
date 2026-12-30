import type { OwnedRepo, RepoCard } from '@myzum/shared';
import { h, outside } from '../dom.ts';
import { housed } from './draft.ts';
import { button } from './fields.ts';
import type { Desk } from './panels.ts';

/** Elegir qué proyectos de GitHub se construyen (ADR 0039). Falta en el editor de tu equipo. */
export interface Picker {
  /** `null` mientras se cargan; `failed` si GitHub no contesta. */
  readonly cards: readonly RepoCard[] | 'failed' | null;
  readonly chosen: Set<number>;
  load: () => void;
  build: (cards: readonly RepoCard[]) => void;
  /** Uno privado, de los que ya están conectados. */
  add: (repo: OwnedRepo) => void;
  /** Un proyecto que no está en GitHub. */
  blank: () => void;
}

export function pickPanel(d: Desk, picker: Picker, room: number): HTMLElement[] {
  const s = d.s.pick;
  const { cards, chosen } = picker;
  const blank = [
    ...others(d, picker),
    h('h3', {}, s.blankHint),
    button(s.blank, () => picker.blank()),
  ];
  if (cards === null) return [h('p', { role: 'status' }, s.loading), ...blank];
  if (cards === 'failed') {
    return [
      h('p', { role: 'alert' }, s.failed),
      h('a', { class: 'again', href: '/auth/login?volver=editar' }, s.signAgain),
      button(s.again, () => picker.load()),
      ...blank,
    ];
  }
  // De golpe, los que se pueden leer en un minuto (ADR 0039).
  const most = Math.min(room, 20);
  const known = housed(d.draft);
  const left = cards.filter((c) => !known.has(c.id));
  if (!left.length) return [h('p', {}, cards.length ? s.all : s.none), ...blank];

  const picked = () => left.filter((c) => chosen.has(c.id));
  const go = button('', () => picker.build(picked()), 'main build');
  const count = () => {
    const n = picked().length;
    go.replaceChildren(n > most ? s.tooMany(most) : s.go(n));
    go.disabled = n === 0 || n > most;
  };
  count();
  const rows = left.map((c) => {
    const box = h('input', { type: 'checkbox', id: `repo-${c.id}` });
    box.checked = chosen.has(c.id);
    box.addEventListener('change', () => {
      if (box.checked) chosen.add(c.id);
      else chosen.delete(c.id);
      count();
    });
    const about = [c.about, c.language].filter(Boolean).join(' · ');
    return h(
      'li',
      {},
      box,
      h(
        'label',
        { for: `repo-${c.id}` },
        h('strong', {}, c.name),
        about ? h('span', {}, about) : null,
      ),
    );
  });
  return [
    h('p', { class: 'hint' }, s.hint),
    h('ul', { class: 'repos', role: 'list' }, ...rows),
    go,
    ...blank,
  ];
}

/**
 * Los conectados que no salen en la lista de públicos: los privados y los que GitHub se haya dejado. Y
 * dónde se añade el que tampoco salga aquí (ADR 0050).
 */
function others(d: Desk, picker: Picker): HTMLElement[] {
  const { repos } = d;
  const s = d.s.pick;
  if (!repos) return [];
  const known = housed(d.draft);
  const { cards } = picker;
  // Mientras llega la lista de públicos no se sabe cuáles faltan en ella.
  const missing = (id: number) =>
    cards === 'failed' || (cards !== null && !cards.some((c) => c.id === id));
  const left = repos.repos.filter((r) => !known.has(r.id) && (r.private || missing(r.id)));
  if (!left.length && !repos.install) return [];
  const rows = left.map((r) => {
    const go = button(s.add, () => (r.private ? picker.add(r) : picker.build([r])));
    go.setAttribute('aria-label', s.addThis(r.name));
    const about = [r.private ? d.s.github.isPrivate : '', r.facts?.about].filter(Boolean);
    return h(
      'li',
      {},
      h('span', {}, h('strong', {}, r.name), h('small', {}, about.join(' · '))),
      go,
    );
  });
  return [
    h('h3', {}, s.others),
    ...(left.length
      ? [
          h('p', { class: 'hint' }, s.othersHint),
          h('ul', { class: 'others', role: 'list' }, ...rows),
        ]
      : []),
    ...(repos.install
      ? [h('p', { class: 'hint' }, s.missing), outside(repos.install, s.missingGo)]
      : []),
  ];
}

/** Falta el permiso para enterarse de lo que pasa en algún repo: un clic, con ellos ya marcados. */
export function connectNote(d: Desk): HTMLElement[] {
  const { repos } = d;
  if (d.local || !repos?.install || d.works.size) return [];
  const connected = new Set(repos.repos.map((r) => r.id));
  const missing = [...housed(d.draft)].filter((id) => !connected.has(id));
  if (!missing.length) return [];
  const ids = missing.map((id) => `&repository_ids%5B%5D=${id}`).join('');
  const url = `${repos.install}/permissions?suggested_target_id=${repos.target}${ids}`;
  const s = d.s.pick;
  return [
    h(
      'div',
      { class: 'connect' },
      h('strong', {}, s.connect),
      h('p', {}, s.connectHint(missing.length)),
      outside(url, s.connectGo),
      h('p', { class: 'hint' }, d.s.github.privacy),
    ),
  ];
}
