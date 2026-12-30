import type { Invite, InviteMode, NewInvite, Project } from '@myzum/shared';
import { h, outside } from '../dom.ts';
import type { Made } from './api.ts';
import { detach, fill, own, put, settle, sourceFor } from './draft.ts';
import { button, checkField, choices, selectField, textField, twice } from './fields.ts';
import type { Desk } from './panels.ts';

/** Lo que hace falta para invitar. Falta entero en el editor de tu equipo: allí no hay directo. */
export interface Guests {
  /** `null` mientras se cargan o si no se han podido leer. */
  readonly invites: readonly Invite[] | null;
  /** La última creada, con su código. Se pierde al salir de aquí. */
  readonly made: Made | null;
  /** Lo que se está rellenando. */
  readonly asking: NewInvite;
  create: () => void;
  remove: (id: string) => void;
  /** Se copia lo que se ve, y se dice. */
  copy: (text: string) => void;
  /** Entra en la ciudad como la ve un invitado. */
  /** Falso si no se ha podido hacer el código. */
  watch: () => Promise<boolean>;
}

/** Copia de `INVITE_DAYS` (`@myzum/shared`), que no se importa por su peso. La compara un test. */
export const DAYS = [1, 7, 30, 90] as const;

const linkOf = (slug: string, code: string) => `${location.origin}/p/${slug}#k=${code}`;

/** Códigos de invitado: crear, copiar y anular. */
export function guestsPanel(d: Desk): HTMLElement[] {
  const { guests, slug, locale } = d;
  const g = d.s.guests;
  if (!guests) return [];
  if (slug === null) return [h('p', {}, g.hint), h('p', {}, g.saveFirst)];
  const { asking, made, invites } = guests;
  const day = (at: number) =>
    new Date(at).toLocaleDateString(locale, { day: 'numeric', month: 'long' });
  const link = made && linkOf(slug, made.code);
  return [
    h('p', { class: 'hint' }, g.hint),
    button(g.watch, () => void guests.watch()),
    made && link
      ? h(
          'section',
          { class: 'made', 'aria-label': g.ready },
          h('h3', {}, g.ready),
          h('p', {}, g.once(made.invite.label)),
          h('code', {}, link),
          h(
            'div',
            { class: 'row' },
            button(g.copyLink, () => guests.copy(link), 'save'),
            button(g.copyCode, () => guests.copy(made.code)),
          ),
        )
      : null,
    h('h3', {}, g.create),
    textField(d.form, {
      label: g.who,
      hint: g.whoHint,
      max: 40,
      value: asking.label,
      onInput: (v) => (asking.label = v),
    }),
    choices<InviteMode>(
      g.sees,
      (['full', 'safe'] as const).map((value) => {
        const [text, note] = g.modes[value];
        return { value, text, note };
      }),
      asking.mode,
      (mode) => mode && (asking.mode = mode),
      'tall',
    ),
    choices<`${(typeof DAYS)[number]}`>(
      g.lasts,
      DAYS.map((n) => ({ value: `${n}` as const, text: g.days(n) })),
      `${asking.days}`,
      (picked) => {
        const days = DAYS.find((n) => `${n}` === picked);
        if (days) asking.days = days;
      },
    ),
    button(g.go, guests.create, 'save'),
    h('h3', {}, g.active),
    invites === null
      ? h('p', {}, g.loadFailed)
      : invites.length
        ? h(
            'ul',
            { class: 'guests', role: 'list' },
            ...invites.map((i) =>
              h(
                'li',
                {},
                h('span', {}, i.label),
                h('small', {}, `${g.modes[i.mode][0]} · ${g.until(day(i.expiresAt))}`),
                twice(g.drop, g.sure, () => guests.remove(i.id)),
              ),
            ),
          )
        : h('p', {}, g.none),
  ].filter((x) => x !== null);
}

/** Lo que hace falta para saber qué cambio es cada cosa. La seguridad se decide aparte. */
const ROUTE = ['branches', 'commitMessages', 'authors'] as const;
const DISPLAY = ['branches', 'commitMessages', 'authors', 'securityDetails'] as const;

/** El permiso para enseñar el edificio de un repo privado, si lo es. */
export function optIn(d: Desk, p: Project): HTMLElement[] {
  const source = p.sources.find((s) => s.connector === 'github');
  if (source?.repoVisibility !== 'private') return [];
  const g = d.s.github;
  return [
    checkField(d.form, {
      label: g.optIn,
      hint: g.optInHint,
      value: source.privateOptIn,
      onPick: (v) => d.change(`${p.id}.optIn`, () => (source.privateOptIn = v)),
    }),
  ];
}

/** De qué repo cuenta las cosas un edificio y qué se deja ver de él. */
export function githubPanel(d: Desk, p: Project, path: string): HTMLElement[] {
  const { form, repos } = d;
  const g = d.s.github;
  if (!repos) return [h('p', {}, g.loadFailed)];
  const more = repos.install ? outside(repos.install, g.more) : null;
  const source = p.sources.find((s) => s.connector === 'github');
  if (!repos.repos.length && !source) {
    return [h('p', {}, g.none), more ?? h('p', {}, g.noApp), h('p', { class: 'hint' }, g.privacy)];
  }
  // Un repo que ya no se ve en GitHub sigue en la lista, para poder quitarlo.
  const lost = source && !repos.repos.some((r) => r.id === source.repoId);
  const options = [
    { value: '', text: g.nothing },
    ...(lost ? [{ value: String(source.repoId), text: g.lost }] : []),
    ...repos.repos.map((r) => ({
      value: String(r.id),
      text: r.private ? `${r.name} · ${g.isPrivate}` : r.name,
    })),
  ];
  const pick = (value: string) => {
    const repo = repos.repos.find((r) => String(r.id) === value);
    if (value && !repo) return;
    let [filled, hidden] = [false, false];
    d.rebuild(() => {
      if (source?.repoVisibility === 'private' && source.repoId !== repo?.id) {
        hidden = detach(p, repos.repos.find((r) => r.id === source.repoId)?.facts);
      }
      const others = p.sources.filter((s) => s.connector !== 'github');
      const next = repo && sourceFor(repo);
      p.sources = next ? [next, ...others] : others;
      filled = repo !== undefined && fill(p, repo, d.s.buildings.fresh);
    });
    if (hidden) d.say(g.hidden);
    else if (filled) d.say(repo?.private ? g.filledPrivate : g.filled);
  };
  const linked = repos.repos.find((r) => r.id === source?.repoId);
  /** Los datos que faltan: si ya se saben, un botón; si no, hay que volver a pasar por GitHub. */
  const facts = () => {
    if (!linked) return null;
    // También si se leyeron antes de que se mirasen sus departamentos (ADR 0048).
    // Uno público lo puede leer cualquiera, si GitHub contesta; al entrar, con el cupo de su dueño.
    const fetchAgain =
      linked.private || d.unread.has(linked.id)
        ? h('a', { class: 'again', href: '/auth/login?volver=editar' }, g.fetch)
        : button(g.fetch, () => d.readRepo(linked.id));
    if (!linked.facts) return fetchAgain;
    if (!fill(structuredClone(p), linked, d.s.buildings.fresh))
      return linked.private || linked.facts.parts ? null : fetchAgain;
    return button(g.fill, () => {
      d.rebuild(() => void fill(p, linked, d.s.buildings.fresh));
      d.say(linked.private ? g.filledPrivate : g.filled);
    });
  };
  /** Sus salas de verdad, para una oficina que ya se ha tocado: ahí no se cambian solas. */
  const departments = () => {
    const parts = linked?.facts?.parts;
    if (!parts?.length) return [];
    const wanted = parts.map((x) => x.name);
    const now = own(structuredClone(p)).rooms.map((r) => r.name.es);
    if (wanted.every((name) => now.includes(name))) return [];
    return [
      h('p', { class: 'hint' }, g.partsHint(wanted)),
      button(g.parts, () => {
        d.rebuild(() => settle(p, parts));
        d.say(g.partsDone);
      }),
    ];
  };
  return [
    h('p', { class: 'hint' }, g.hint),
    selectField(form, {
      label: g.repo,
      path: `${path}.sources`,
      value: source ? String(source.repoId) : '',
      options,
      onPick: pick,
    }),
    facts(),
    ...departments(),
    more,
    ...(source
      ? [
          ...optIn(d, p),
          h('h3', {}, g.shows),
          h('p', { class: 'hint' }, g.showsHint),
          ...(ROUTE.every((key) => source.display[key])
            ? []
            : [
                h('p', { class: 'hint' }, g.routeHint),
                button(g.route, () => {
                  d.rebuild(() => ROUTE.forEach((key) => (source.display[key] = true)));
                  d.say(g.routeDone);
                }),
              ]),
          ...DISPLAY.map((key) =>
            checkField(form, {
              label: g.display[key][0],
              hint: g.display[key][1],
              value: source.display[key],
              onPick: (v) => d.change(`${p.id}.${key}`, () => (source.display[key] = v)),
            }),
          ),
          textField(form, {
            label: g.release,
            hint: g.releaseHint,
            max: 100,
            value: source.releaseWorkflow ?? '',
            onInput: (v) =>
              d.change(`${p.id}.release`, () =>
                put(source, 'releaseWorkflow', v.trim() || undefined),
              ),
          }),
        ]
      : []),
  ].filter((x) => x !== null);
}
