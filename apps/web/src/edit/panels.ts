import { isCommon } from '@myzum/engine';
import type {
  AgentLook,
  AgentRole,
  CityTime,
  LocalizedText,
  Locale,
  PageLinkKind,
  Project,
  ProjectLinkKind,
  RoomKind,
  TowerExtra,
  TowerFacade,
  TowerHeight,
  TowerLook,
  TowerShape,
  VisitorMode,
  ProjectShows,
  FurnitureKind,
} from '@myzum/shared';
import { h } from '../dom.ts';
import { STRINGS, textIn } from '../i18n.ts';
import { planOf } from '../plan.ts';
import type { CvInfo, Repos } from './api.ts';
import {
  dropRoom,
  heldBack,
  move,
  newAgent,
  newProject,
  newRoom,
  own,
  put,
  retype,
} from './draft.ts';
import type { Agent, Draft, Room } from './draft.ts';
import {
  bothFields,
  button,
  checkField,
  choices,
  colorField,
  filePicker,
  selectField,
  several,
  textField,
  twice,
} from './fields.ts';
import type { Form } from './fields.ts';
import { githubPanel, guestsPanel, optIn } from './guests.ts';
import type { Guests } from './guests.ts';
import type * as Furnishing from './furnish.ts';
import type * as Helping from './ai.ts';
import type { CrewDesk } from './ai.ts';
import { connectNote, pickPanel } from './pick.ts';
import type { Picker } from './pick.ts';
import { EDIT } from './strings.ts';
import type { EditStrings } from './strings.ts';

export type HomeTab = keyof EditStrings['tabs'];
export type ProjectTab = keyof EditStrings['projectTabs'];
/** Qué se está editando. */
export type Place =
  | { at: 'home'; tab: HomeTab; /** Eligiendo qué proyectos construir. */ pick?: boolean }
  | {
      at: 'project';
      id: string;
      tab: ProjectTab;
      agent?: string;
      room?: string;
      /** La pantalla de su IA. */ ai?: true;
    };

/** Lo que un panel necesita del editor. */
export interface Desk {
  readonly draft: Draft;
  readonly locale: Locale;
  readonly s: EditStrings;
  readonly form: Form;
  readonly login: string;
  /** Sin la clave: aquí no se puede subir un PDF. */
  readonly cvFile: CvInfo | null | undefined;
  /** Páginas del PDF elegido que subirá al guardar por primera vez. */
  readonly cvReady: number | null;
  /** Es el editor de tu equipo: ni cuenta que borrar, ni GitHub, ni directo. */
  readonly local: boolean;
  /** Y desde aquí se puede poner en marcha la plataforma. */
  readonly platform: boolean;
  /** Dirección ya guardada, o `null` si la ciudad aún no existe. */
  readonly slug: string | null;
  readonly repos: Repos | null;
  /** Lee lo que cuenta GitHub de un repo público, sin salir del editor. */
  readonly readRepo: (id: number) => void;
  /** Con los que no ha podido: para esos hay que volver a entrar. */
  readonly unread: ReadonlySet<number>;
  readonly guests: Guests | null;
  /** Falta en el editor de tu equipo. */
  readonly crew: CrewDesk | null;
  readonly picker: Picker | null;
  /** Proyectos en obras, por id, y hasta dónde pueden subir (de 0 a 1). */
  readonly works: ReadonlyMap<string, number>;
  /** Cambia un campo. `key` lo identifica, para deshacer de una vez lo que se escribe seguido. */
  change: (key: string, how: () => void) => void;
  /** Cambia algo que obliga a rehacer el panel. */
  rebuild: (how: () => void) => void;
  go: (place: Place) => void;
  say: (text: string) => void;
  tower: (shape: TowerShape) => Node;
  person: (look: AgentLook) => Node;
  /** El dibujo de un mueble. */
  piece: (kind: FurnitureKind) => Node;
  sendCv: (file: File | null) => void;
  download: () => void;
  upload: (file: File) => void;
  dropAccount: () => void;
}

const FACADES = [
  '#c9c2f2',
  '#8fb8e8',
  '#7fc8b8',
  '#9fcf8f',
  '#f0c98a',
  '#e79a7c',
  '#d98cae',
  '#b7bfcc',
] as const;
const TRIMS = ['#ffd24a', '#ff8a5c', '#ff5f7e', '#8ff0ff', '#7ee6a1', '#ffffff'] as const;
const BACKS = ['#3b1a66', '#123a63', '#0f4a4a', '#5a1f3d', '#2b2b33'] as const;
const FLOORS = ['#0f0819', '#07121f', '#041a1a', '#1c0812', '#0c0c10'] as const;
const PROJECT_KINDS: readonly ProjectLinkKind[] = ['code', 'site', 'docs', 'video'];
const PAGE_KINDS: readonly PageLinkKind[] = ['github', 'linkedin', 'gitlab', 'web', 'blog', 'cv'];
/** Los mismos topes que comprueba el servidor (`packages/shared`). */
const MOST = {
  extras: 5,
  projects: 50,
  agents: 12,
  rooms: 12,
  experience: 8,
  education: 6,
} as const;

const keysOf = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as T[];
const list = (text: string): string[] | undefined => {
  const items = text
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  return items.length ? items : undefined;
};

function linkFields<K extends ProjectLinkKind | PageLinkKind>(
  d: Desk,
  kinds: readonly K[],
  path: string,
  links: readonly { kind: K; url: string }[] | undefined,
  save: (links: { kind: K; url: string }[] | undefined) => void,
): HTMLElement[] {
  const now = new Map(links?.map((l) => [l.kind, l.url]));
  return kinds.map((kind) =>
    textField(d.form, {
      label: STRINGS[d.locale].links[kind],
      path: `${path}.${kind}`,
      type: 'url',
      placeholder: 'https://',
      max: 300,
      value: now.get(kind) ?? '',
      onInput: (url) =>
        d.change(`${path}.${kind}`, () => {
          if (url.trim()) now.set(kind, url.trim());
          else now.delete(kind);
          const next = kinds.flatMap((k) => {
            const to = now.get(k);
            return to === undefined ? [] : [{ kind: k, url: to }];
          });
          save(next.length ? next : undefined);
        }),
    }),
  );
}

function buildings(d: Desk): HTMLElement[] {
  const { s, draft } = d;
  const rows = draft.projects.map((p, i) => {
    const shift = (to: number, name: string, sign: string) => {
      const b = button(sign, () => d.rebuild(() => void move(draft.projects, i, to)), 'small');
      b.setAttribute('aria-label', `${name}: ${p.name}`);
      b.disabled = to < 0 || to >= draft.projects.length;
      return b;
    };
    const open = button(p.name, () => d.go(frontOf(p)), 'open');
    open.setAttribute('aria-label', s.buildings.edit(p.name));
    const upTo = d.works.get(p.id);
    open.disabled = upTo !== undefined;
    const note =
      upTo !== undefined
        ? upTo < 1
          ? s.pick.reading
          : s.pick.rising
        : p.visibility === 'hidden'
          ? s.buildings.hidden
          : heldBack(p)
            ? s.buildings.held
            : '';
    return h(
      'li',
      {},
      open,
      note ? h('small', {}, note) : null,
      shift(i - 1, s.up, '↑'),
      shift(i + 1, s.down, '↓'),
    );
  });
  const add = button(s.buildings.add, () => {
    if (d.picker) return d.go({ at: 'home', tab: 'buildings', pick: true });
    const p = newProject(draft, s.buildings.fresh);
    d.rebuild(() => undefined);
    d.go({ at: 'project', id: p.id, tab: 'facts' });
  });
  const full = draft.projects.length >= MOST.projects;
  return [
    ...connectNote(d),
    h('p', { class: 'hint' }, rows.length ? s.buildings.hint : s.buildings.empty),
    h('ul', { class: 'buildings', role: 'list' }, ...rows),
    full ? h('p', { class: 'hint' }, s.buildings.full) : add,
  ];
}

function city(d: Desk): HTMLElement[] {
  const { s, draft, form } = d;
  const { page, visitors } = draft;
  const { theme } = page;
  const color = (key: 'bgFrom' | 'bgTo' | 'accent', label: string, colors: readonly string[]) =>
    colorField(form, {
      label,
      own: s.own,
      colors,
      path: `page.theme.${key}`,
      value: theme[key],
      onPick: (v) => d.change(`theme.${key}`, () => void (v && (theme[key] = v))),
    });
  return [
    choices<VisitorMode>(
      s.city.mode,
      keysOf(s.city.modes).map((value) => {
        const [text, note] = s.city.modes[value];
        return { value, text, note };
      }),
      visitors.defaultMode === 'sim' ? 'sim' : 'safe',
      (mode) => d.change('mode', () => void (mode && (visitors.defaultMode = mode))),
      'tall',
    ),
    d.local ? null : h('p', { class: 'hint' }, s.city.real),
    d.local
      ? null
      : checkField(form, {
          label: s.city.listed,
          hint: s.city.listedHint,
          value: visitors.listed === true,
          onPick: (v) => d.change('listed', () => put(visitors, 'listed', v || undefined)),
        }),
    choices<CityTime>(
      s.city.time,
      keysOf(s.city.times).map((value) => ({ value, text: s.city.times[value] })),
      theme.time ?? 'night',
      (time) => d.change('time', () => put(theme, 'time', time ?? undefined)),
    ),
    h('h3', {}, s.city.palette),
    color('accent', s.city.accent, TRIMS),
    color('bgFrom', s.city.from, BACKS),
    color('bgTo', s.city.to, FLOORS),
    textField(form, {
      label: s.city.owner,
      path: 'page.displayName',
      max: 60,
      value: page.displayName,
      onInput: (v) => d.change('displayName', () => (page.displayName = v)),
    }),
    ...bothFields(form, {
      label: s.city.title,
      english: s.english,
      path: 'page.title',
      max: 80,
      value: page.title,
      onInput: (v) => d.change('title', () => (page.title = v ?? { es: '' })),
    }),
    ...bothFields(form, {
      label: s.city.tagline,
      english: s.english,
      path: 'page.tagline',
      max: 160,
      value: page.tagline,
      onInput: (v) => d.change('tagline', () => put(page, 'tagline', v)),
    }),
    textField(form, {
      label: s.city.slug,
      hint: s.city.slugHint,
      path: 'page.slug',
      max: 32,
      value: page.slug,
      onInput: (v) => d.change('slug', () => (page.slug = v.trim())),
    }),
    h('h3', {}, s.city.links),
    ...linkFields(d, PAGE_KINDS, 'page.links', page.links, (v) => put(page, 'links', v)),
  ].filter((x) => x !== null);
}

/** Lista de cosas que se pliegan: experiencia, estudios o salas. */
function folds<T>(
  items: readonly T[],
  titleOf: (item: T) => string,
  inside: (item: T, index: number) => (HTMLElement | null)[],
  isOpen?: (item: T) => boolean,
): HTMLElement[] {
  return items.map((item, i) => {
    const fold = h(
      'details',
      { class: 'fold' },
      h('summary', {}, titleOf(item)),
      ...inside(item, i),
    );
    fold.open = isOpen?.(item) ?? false;
    return fold;
  });
}

function curriculum(d: Desk): HTMLElement[] {
  const { s, draft, form, cvFile, cvReady } = d;
  const c = s.cv;
  const has = cvFile || cvReady !== null;
  const { page } = draft;
  /** Al escribir se crea el CV, y al vaciarlo del todo desaparece. */
  const edit = (key: string, how: (cv: NonNullable<typeof page.cv>) => void) =>
    d.change(`cv.${key}`, () => {
      const cv = (page.cv ??= {});
      how(cv);
      if (!Object.keys(cv).length) put(page, 'cv', undefined);
    });
  const both = (
    label: string,
    path: string,
    max: number,
    value: LocalizedText | undefined,
    save: (v: LocalizedText | undefined) => void,
    area = false,
  ) =>
    bothFields(form, {
      label,
      english: s.english,
      path: `page.cv.${path}`,
      max,
      area,
      value,
      onInput: (v) => edit(path, () => save(v)),
    });
  const line = (
    label: string,
    path: string,
    max: number,
    value: string | undefined,
    save: (v: string) => void,
    hint?: string,
  ) =>
    textField(form, {
      label,
      hint,
      path: `page.cv.${path}`,
      max,
      value: value ?? '',
      onInput: (v) => edit(path, () => save(v)),
    });
  const jobs = page.cv?.experience ?? [];
  const studies = page.cv?.education ?? [];
  const year = String(new Date().getFullYear());
  return [
    ...(cvFile === undefined && d.local
      ? []
      : [
          h('h3', {}, c.file),
          h('p', { class: 'hint' }, c.fileHint),
          cvReady !== null
            ? h('p', {}, c.ready(cvReady))
            : cvFile
              ? h('p', {}, c.has(cvFile.pages))
              : null,
          cvFile?.contacts ? h('p', { class: 'warn' }, c.contacts) : null,
          h(
            'div',
            { class: 'row' },
            filePicker(has ? c.change : c.pick, 'application/pdf,.pdf', d.sendCv),
            has ? button(c.drop, () => d.sendCv(null), 'danger') : null,
          ),
          h('h3', {}, c.written),
          h('p', { class: 'hint' }, c.writtenHint),
        ].filter((x) => x !== null)),
    ...both(c.headline, 'headline', 80, page.cv?.headline, (v) =>
      put((page.cv ??= {}), 'headline', v),
    ),
    ...both(c.about, 'about', 800, page.cv?.about, (v) => put((page.cv ??= {}), 'about', v), true),
    h('h3', {}, c.experience),
    ...folds(
      jobs,
      (job) => `${textIn(job.role, d.locale)}, ${job.place}`,
      (job, i) => {
        const at = `experience.${i}`;
        return [
          ...both(c.role, `${at}.role`, 80, job.role, (v) => (job.role = v ?? { es: '' })),
          line(c.place, `${at}.place`, 60, job.place, (v) => (job.place = v)),
          line(c.start, `${at}.from`, 7, job.from, (v) => (job.from = v.trim())),
          line(
            c.end,
            `${at}.to`,
            7,
            job.to,
            (v) => put(job, 'to', v.trim() || undefined),
            c.endHint,
          ),
          ...both(c.text, `${at}.text`, 1200, job.text, (v) => put(job, 'text', v), true),
          button(
            s.remove,
            () =>
              d.rebuild(() => {
                jobs.splice(i, 1);
                if (!jobs.length && page.cv) put(page.cv, 'experience', undefined);
              }),
            'danger',
          ),
        ];
      },
    ),
    jobs.length < MOST.experience
      ? button(s.add, () =>
          d.rebuild(() => {
            const cv = (page.cv ??= {});
            (cv.experience ??= []).unshift({ role: { es: c.role }, place: c.place, from: year });
          }),
        )
      : null,
    h('h3', {}, c.education),
    ...folds(
      studies,
      (e) => `${textIn(e.title, d.locale)}, ${e.place}`,
      (e, i) => {
        const at = `education.${i}`;
        return [
          ...both(c.studied, `${at}.title`, 100, e.title, (v) => (e.title = v ?? { es: '' })),
          line(c.place, `${at}.place`, 60, e.place, (v) => (e.place = v)),
          line(c.year, `${at}.year`, 7, e.year, (v) => put(e, 'year', v.trim() || undefined)),
          button(
            s.remove,
            () =>
              d.rebuild(() => {
                studies.splice(i, 1);
                if (!studies.length && page.cv) put(page.cv, 'education', undefined);
              }),
            'danger',
          ),
        ];
      },
    ),
    studies.length < MOST.education
      ? button(s.add, () =>
          d.rebuild(() => {
            const cv = (page.cv ??= {});
            (cv.education ??= []).unshift({ title: { es: c.studied }, place: c.place });
          }),
        )
      : null,
    h('h3', {}, c.skills),
    textField(form, {
      label: c.skills,
      hint: c.skillsHint,
      path: 'page.cv.skills',
      area: true,
      max: 1700,
      value: page.cv?.skills?.join(', ') ?? '',
      onInput: (v) => edit('skills', (cv) => put(cv, 'skills', list(v))),
    }),
  ].filter((x) => x !== null);
}

function more(d: Desk): HTMLElement[] {
  const m = d.s.more;
  const parts = [
    h('h3', {}, m.copy),
    h('p', { class: 'hint' }, m.copyHint),
    h(
      'div',
      { class: 'row' },
      button(m.download, d.download),
      filePicker(m.upload, 'application/json,.json', d.upload),
    ),
    ...(d.platform
      ? [
          h('h3', {}, m.platform),
          h('p', { class: 'hint' }, m.platformHint),
          h('p', {}, h('a', { href: '/plataforma' }, m.platformGo)),
        ]
      : []),
  ];
  if (d.local) return parts;
  const drop = button(m.accountDrop, d.dropAccount, 'danger');
  drop.disabled = true;
  return [
    ...parts,
    h('h3', {}, m.account),
    textField(d.form, {
      label: m.accountHint(d.login),
      max: 60,
      value: '',
      onInput: (v) => (drop.disabled = v.trim() !== d.login),
    }),
    drop,
  ];
}

function look(d: Desk, p: Project, path: string): HTMLElement[] {
  const { s, form } = d;
  /** Un aspecto sin nada elegido es lo mismo que ninguno. */
  const edit = <K extends keyof TowerLook>(key: K, value: TowerLook[K] | undefined) =>
    d.change(`${p.id}.${key}`, () => {
      const tower: TowerLook = { ...p.tower };
      put(tower, key, value);
      put(p, 'tower', Object.keys(tower).length ? tower : undefined);
    });
  return [
    choices<TowerShape>(
      s.look.shape,
      [
        ...keysOf(s.look.shapes).map((value) => ({
          value,
          text: s.look.shapes[value],
          picture: d.tower(value),
        })),
      ],
      p.tower?.shape ?? null,
      (v) => edit('shape', v ?? undefined),
      'pictures',
    ),
    colorField(form, {
      label: s.look.color,
      automatic: s.automatic,
      own: s.own,
      colors: FACADES,
      path: `${path}.tower.color`,
      value: p.tower?.color,
      onPick: (v) => edit('color', v),
    }),
    colorField(form, {
      label: s.look.trim,
      automatic: s.automatic,
      own: s.own,
      colors: TRIMS,
      path: `${path}.tower.trim`,
      value: p.tower?.trim,
      onPick: (v) => edit('trim', v),
    }),
    choices<TowerHeight>(
      s.look.height,
      [
        { value: 'low', text: s.look.heights.low },
        { value: null, text: s.look.heights.usual },
        { value: 'tall', text: s.look.heights.tall },
      ],
      p.tower?.height ?? null,
      (v) => edit('height', v ?? undefined),
    ),
    choices<TowerFacade>(
      s.look.facade,
      [
        { value: null, text: s.look.facades.usual },
        ...(['grid', 'bands', 'fins'] as const).map((value) => ({
          value,
          text: s.look.facades[value],
        })),
      ],
      p.tower?.facade ?? null,
      (v) => edit('facade', v ?? undefined),
    ),
    several<TowerExtra>(
      s.look.extras,
      s.look.extrasHint(MOST.extras),
      keysOf(s.look.extraNames).map((value) => ({ value, text: s.look.extraNames[value] })),
      p.tower?.extras ?? [],
      MOST.extras,
      (v) => edit('extras', v.length ? v : undefined),
    ),
    button(s.look.reset, () => d.rebuild(() => put(p, 'tower', undefined))),
  ];
}

function person(
  d: Desk,
  p: Project,
  a: Agent,
  path: string,
  card: HTMLElement | undefined,
): HTMLElement {
  const { s, form } = d;
  const t = s.people;
  const { rooms, agents } = own(p);
  return h(
    'section',
    { class: 'person', 'aria-label': a.name },
    textField(form, {
      label: t.name,
      path: `${path}.name`,
      max: 30,
      value: a.name,
      onInput: (v) => {
        d.change(`${p.id}.${a.id}.name`, () => (a.name = v));
        card?.replaceChildren(v);
      },
    }),
    choices<AgentLook>(
      t.look,
      [
        ...keysOf(t.looks).map((value) => ({
          value,
          text: t.looks[value],
          picture: d.person(value),
        })),
        { value: null, text: t.byRole },
      ],
      a.look ?? null,
      (v) => d.change(`${p.id}.${a.id}.look`, () => put(a, 'look', v ?? undefined)),
      'pictures',
    ),
    selectField<AgentRole>(form, {
      label: t.role,
      path: `${path}.role`,
      value: a.role,
      options: keysOf(t.roles).map((value) => ({ value, text: t.roles[value] })),
      onPick: (v) => d.change(`${p.id}.${a.id}.role`, () => (a.role = v)),
    }),
    selectField(form, {
      label: t.room,
      path: `${path}.room`,
      value: a.room,
      options: rooms
        .filter((r) => !isCommon(r.kind) || r.id === a.room)
        .map((r) => ({ value: r.id, text: textIn(r.name, d.locale) })),
      onPick: (v) => d.change(`${p.id}.${a.id}.room`, () => (a.room = v)),
    }),
    // A qué agente de IA representa: el nombre de su puesto en Claude Code (ADR 0045).
    d.local
      ? null
      : textField(form, {
          label: s.crew.post,
          hint: s.crew.postHint,
          path: `${path}.crew`,
          max: 40,
          value: a.crew ?? '',
          onInput: (v) =>
            d.change(`${p.id}.${a.id}.crew`, () =>
              put(a, 'crew', v.trim().toLowerCase() || undefined),
            ),
        }),
    button(
      t.drop,
      () => {
        d.rebuild(() => void agents.splice(agents.indexOf(a), 1));
        d.go({ at: 'project', id: p.id, tab: 'people' });
      },
      'danger',
    ),
  );
}

/** Cómo se llama una sala de ese tipo si nadie le pone otro nombre. */
const roomName = (kind: RoomKind): LocalizedText => ({
  es: EDIT.es.people.kinds[kind],
  en: EDIT.en.people.kinds[kind],
});

/** La oficina, sala a sala: de qué tipo es cada una y quién trabaja en ella. */
/** El plano y el catálogo de muebles: se descargan al abrir la primera sala. */
let furnishing: typeof Furnishing | null = null;
let helping: typeof Helping | undefined;

/** Real, simulado o en calma: lo decide el dueño para cada edificio (ADR 0046). */
function showsField(d: Desk, p: Project): HTMLElement {
  const { title, city, options } = d.s.shows;
  // En un sitio personal no hay nada real que enseñar.
  const real = keysOf(options).filter((v) => v !== 'real' || !d.local);
  return choices<ProjectShows | 'city'>(
    title,
    [
      { value: 'city', text: city[0], note: city[1] },
      ...real.map((value) => ({ value, text: options[value][0], note: options[value][1] })),
    ],
    p.shows ?? 'city',
    (v) => d.change(`${p.id}.shows`, () => put(p, 'shows', v === 'city' || !v ? undefined : v)),
    'tall',
  );
}

/** Toda la gente de la oficina junta: dónde trabaja cada uno, a quién representa y quién sobra. */
function staff(d: Desk, p: Project): (HTMLElement | null)[] {
  const t = d.s.people;
  const { rooms, agents } = own(p);
  const desks = (a: Agent) =>
    rooms
      .filter((r) => !isCommon(r.kind) || r.id === a.room)
      .map((r) => ({ value: r.id, text: textIn(r.name, d.locale) }));
  const leave = (who: readonly Agent[]) => {
    d.rebuild(() => (p.agents = agents.filter((a) => !who.includes(a))));
    d.say(t.left(who.map((a) => a.name)));
  };
  const spare = agents.filter((a) => !a.crew);
  return [
    h('h3', {}, t.staff(agents.length, MOST.agents)),
    h('p', { class: 'hint' }, t.staffHint),
    // Solo si se sabe quién es de su equipo; si no, se irían todos.
    spare.length && spare.length < agents.length
      ? button(t.trim(spare.map((a) => a.name)), () => leave(spare))
      : null,
    h(
      'ul',
      { class: 'staff', role: 'list' },
      ...agents.map((a) => {
        const go = button(t.leave, () => leave([a]), 'danger');
        go.setAttribute('aria-label', `${t.leave}: ${a.name}`);
        return h(
          'li',
          {},
          selectField(d.form, {
            label: a.name,
            hint: a.crew ? t.standsFor(a.crew) : t.standsForNone,
            value: a.room,
            options: desks(a),
            onPick: (v) => d.rebuild(() => (a.room = v)),
          }),
          go,
        );
      }),
    ),
    agents.length < MOST.agents
      ? button(t.add, () => {
          let id: string | undefined;
          d.rebuild(() => (id = newAgent(p, t.fresh)?.id));
          if (id !== undefined) d.go({ at: 'project', id: p.id, tab: 'people', agent: id });
        })
      : null,
  ];
}

function people(
  d: Desk,
  p: Project,
  path: string,
  { agent: chosen, room, ai }: { agent?: string; room?: string; ai?: true },
): HTMLElement[] {
  const { s, form } = d;
  const t = s.people;
  if (!planOf(p)) return [h('p', {}, t.noOffice)];
  const { rooms, agents } = own(p);
  const at = agents.findIndex((a) => a.id === chosen);
  const current = agents[at];
  let card: HTMLElement | undefined;
  const crew = (r: Room) => {
    const cards = agents
      .filter((a) => a.room === r.id)
      .map((a) => {
        const same = a === current;
        const b = button(a.name, () =>
          d.go({ at: 'project', id: p.id, tab: 'people', ...(!same && { agent: a.id }) }),
        );
        b.setAttribute('aria-pressed', String(same));
        if (same) card = b;
        return h('li', {}, b);
      });
    const add = button(
      t.add,
      () => {
        let id: string | undefined;
        d.rebuild(() => (id = newAgent(p, t.fresh, r.id)?.id));
        if (id !== undefined) d.go({ at: 'project', id: p.id, tab: 'people', agent: id });
      },
      'add',
    );
    return h(
      'ul',
      { class: 'crew', role: 'list' },
      ...cards,
      agents.length < MOST.agents ? h('li', {}, add) : null,
    );
  };
  if (ai && helping) return helping.aiPanel(d, p);
  if (ai) {
    void import('./ai.ts').then(
      (m) => {
        helping = m;
        d.go({ at: 'project', id: p.id, tab: 'people', ai });
      },
      () => d.say(s.furnish.loading),
    );
    return [h('p', { class: 'hint' }, s.furnish.loading)];
  }
  const inside = rooms.find((r) => r.id === room);
  if (inside && furnishing) return furnishing.furnishPanel(d, p, inside);
  if (inside) {
    const again = () => d.go({ at: 'project', id: p.id, tab: 'people', room: inside.id });
    void import('./furnish.ts').then(
      (m) => {
        furnishing = m;
        again();
      },
      () => d.say(s.furnish.loading),
    );
    return [h('p', { class: 'hint' }, s.furnish.loading)];
  }
  const list = folds(
    rooms,
    (r) => {
      const [name, kind] = [textIn(r.name, d.locale), t.kinds[r.kind]];
      const who = agents.filter((a) => a.room === r.id).length;
      return [name, name === kind ? null : kind, who ? t.crew(who) : null]
        .filter((x) => x !== null)
        .join(' · ');
    },
    (r, i) => [
      // En el comedor y la recepción solo hay quien está parado.
      isCommon(r.kind) ? null : crew(r),
      button(t.furnish, () => d.go({ at: 'project', id: p.id, tab: 'people', room: r.id })),
      selectField<RoomKind>(form, {
        label: t.roomKind,
        path: `${path}.rooms.${i}.kind`,
        value: r.kind,
        options: keysOf(t.kinds).map((value) => ({ value, text: t.kinds[value] })),
        onPick: (v) => {
          let done = false;
          d.rebuild(() => (done = retype(p, r, v, roomName)));
          if (!done) d.say(t.lastRoom);
        },
      }),
      ...bothFields(form, {
        label: t.name,
        english: s.english,
        path: `${path}.rooms.${i}.name`,
        max: 40,
        value: r.name,
        onInput: (v) => d.change(`${p.id}.${r.id}.name`, () => (r.name = v ?? { es: '' })),
      }),
      button(
        t.dropRoom,
        () => {
          let done = false;
          d.rebuild(() => (done = dropRoom(p, r.id)));
          if (!done) return d.say(t.lastRoom);
          // Todas plegadas: si no, se abriría la siguiente en su lugar.
          d.go({ at: 'project', id: p.id, tab: 'people' });
        },
        'danger',
      ),
    ],
    (r) => r.id === current?.room,
  );
  const team = (d.crew?.keys ?? []).filter((k) => k.projectId === p.id);
  return [
    showsField(d, p),
    h('p', { class: 'hint' }, t.hint),
    current ? person(d, p, current, `${path}.agents.${at}`, card) : null,
    h('h3', {}, t.ai),
    h(
      'p',
      { class: 'hint' },
      team.length ? t.aiNow([...new Set(team.map((k) => k.ai))].length) : t.aiHint,
    ),
    button(
      team.length ? t.aiSee : t.aiConnect,
      () => d.go({ at: 'project', id: p.id, tab: 'people', ai: true }),
      'main build',
    ),
    team.length ? button(t.aiLive, () => d.crew?.live()) : null,
    ...staff(d, p),
    h('h3', {}, t.rooms(rooms.length, MOST.rooms)),
    ...list,
    rooms.length < MOST.rooms
      ? button(t.addRoom, () =>
          d.rebuild(() => {
            const kind =
              keysOf(t.kinds).find((k) => !rooms.some((r) => r.kind === k)) ?? 'frontend';
            newRoom(p, kind, roomName(kind));
          }),
        )
      : null,
  ].filter((x) => x !== null);
}

function facts(d: Desk, p: Project, path: string, title: HTMLElement): HTMLElement[] {
  const { s, form, draft } = d;
  const f = s.facts;
  return [
    textField(form, {
      label: f.name,
      path: `${path}.name`,
      max: 60,
      value: p.name,
      onInput: (v) => {
        d.change(`${p.id}.name`, () => (p.name = v));
        title.replaceChildren(v);
      },
    }),
    ...bothFields(form, {
      label: f.summary,
      english: s.english,
      path: `${path}.summary`,
      max: 400,
      area: true,
      value: p.summary,
      onInput: (v) => d.change(`${p.id}.summary`, () => (p.summary = v ?? { es: '' })),
    }),
    textField(form, {
      label: f.stack,
      hint: f.stackHint,
      path: `${path}.stack`,
      max: 220,
      value: p.stack?.join(', ') ?? '',
      onInput: (v) => d.change(`${p.id}.stack`, () => put(p, 'stack', list(v))),
    }),
    checkField(form, {
      label: f.visible,
      hint: f.visibleHint,
      value: p.visibility === 'public',
      onPick: (v) => d.change(`${p.id}.visibility`, () => (p.visibility = v ? 'public' : 'hidden')),
    }),
    ...optIn(d, p),
    h('h3', {}, f.links),
    ...linkFields(d, PROJECT_KINDS, `${path}.links`, p.links, (v) => put(p, 'links', v)),
    twice(f.drop, f.sure(p.name), () => {
      d.rebuild(() => void draft.projects.splice(draft.projects.indexOf(p), 1));
      d.go({ at: 'home', tab: 'buildings' });
    }),
  ];
}

const HOME = { buildings, city, cv: curriculum, guests: guestsPanel, more } satisfies Record<
  HomeTab,
  (d: Desk) => HTMLElement[]
>;

/** El panel de lo que se está editando: pestañas y campos. */
export function panelOf(d: Desk, place: Place): HTMLElement[] {
  const { s, draft } = d;
  d.form.clear();
  const tabs = <T extends string>(names: Record<T, string>, now: T, to: (tab: T) => Place) =>
    h(
      'nav',
      { class: 'tabs', 'aria-label': s.title },
      ...keysOf(names)
        .filter((tab) => !d.local || (tab !== 'guests' && tab !== 'github'))
        .map((tab) => {
          const b = button(names[tab], () => d.go(to(tab)));
          b.setAttribute('aria-current', String(tab === now));
          return b;
        }),
    );
  const at = place.at === 'project' ? draft.projects.findIndex((p) => p.id === place.id) : -1;
  const project = draft.projects[at];
  if (place.at === 'home' || !project) {
    const tab = place.at === 'home' ? place.tab : 'buildings';
    const picker = place.at === 'home' && place.pick ? d.picker : null;
    const room = MOST.projects - draft.projects.length;
    return [
      h('h2', { tabindex: '-1' }, picker ? s.pick.title : s.tabs[tab]),
      tabs(s.tabs, tab, (t) => ({ at: 'home', tab: t })),
      ...(picker ? pickPanel(d, picker, room) : HOME[tab](d)),
    ];
  }
  const path = `projects.${at}`;
  const { id } = project;
  const title = h('h2', { tabindex: '-1' }, project.name);
  const inside =
    place.tab === 'look'
      ? look(d, project, path)
      : place.tab === 'people'
        ? people(d, project, path, place)
        : place.tab === 'github'
          ? githubPanel(d, project, path)
          : facts(d, project, path, title);
  return [
    button(s.back, () => d.go({ at: 'home', tab: 'buildings' }), 'back'),
    title,
    tabs(s.projectTabs, place.tab, (t) => ({ at: 'project', id, tab: t })),
    ...inside,
  ];
}

/** Al abrir un edificio se entra en su oficina. Si no tiene, lo que hay que ver es por fuera. */
export const frontOf = (p: Project): Place => ({
  at: 'project',
  id: p.id,
  tab: planOf(p) ? 'people' : 'look',
});

/** Dónde se corrige un error, según el sitio de la config que señala el servidor. */
export function placeOf(path: string, draft: Draft): Place {
  const [top, index, part, which] = path.split('.');
  const project = top === 'projects' ? draft.projects[Number(index)] : undefined;
  if (project) {
    const { id } = project;
    if (part === 'sources') return { at: 'project', id, tab: 'github' };
    if (part === 'tower') return { at: 'project', id, tab: 'look' };
    if (part === 'rooms') return { at: 'project', id, tab: 'people' };
    if (part === 'agents') {
      const agent = project.agents?.[Number(which)]?.id;
      return { at: 'project', id, tab: 'people', ...(agent !== undefined && { agent }) };
    }
    return { at: 'project', id, tab: 'facts' };
  }
  if (top === 'projects') return { at: 'home', tab: 'buildings' };
  return { at: 'home', tab: index === 'cv' ? 'cv' : 'city' };
}

/** Los enlaces se enseñan por tipo, y el servidor los señala por posición. */
export function fieldPath(path: string, draft: Draft): string {
  return path.replace(/^(.*\.links)\.(\d+)(?:\..*)?$/, (all, head: string, at: string) => {
    const [top, index] = head.split('.');
    const links = top === 'page' ? draft.page.links : draft.projects[Number(index)]?.links;
    const kind = links?.[Number(at)]?.kind;
    return kind ? `${head}.${kind}` : all;
  });
}
