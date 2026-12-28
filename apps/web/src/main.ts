import type { Locale, PublicPage, PublicProject } from '@myzum/shared';
import { loadMe, signOut } from './account.ts';
import type { Me } from './account.ts';
import { Activity } from './activity.ts';
import { loadPage, slugFromPath } from './api.ts';
import { BRAND } from './brand.ts';
import { codeDialog } from './code-view.ts';
import { cardsView } from './cards-view.ts';
import type { LiveView } from './cards-view.ts';
import { CityHost, cityView } from './city.ts';
import { holoPages } from './cv.ts';
import { h } from './dom.ts';
import { favourites, toggleFavourite } from './favourites.ts';
import { headerView } from './header.ts';
import { homeView } from './home-view.ts';
import type { Header, HeaderOptions, View } from './header.ts';
import { initialLocale, saveLocale, STRINGS, textIn } from './i18n.ts';
import { LiveLink, codeIn, dropCodes, saveCode, savedCode } from './live.ts';
import { looksFor, shared } from './modes.ts';
import type { Look } from './modes.ts';
import type * as Inside from './inside.ts';
import { hasOffice } from './office.ts';
import { savedView, saveView } from './prefs.ts';
import { dropDraft, purgeDraft } from './kept.ts';
import { anchorOf, connectedView, noticeView, textView } from './text-view.ts';
import { applyTheme, palette } from './theme.ts';

const root = document.documentElement;
const app = document.getElementById('app');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let locale: Locale = initialLocale();
let page: PublicPage | null = null;
/** Cómo se mira cada edificio, y lo que ha elegido quien mira (ADR 0046). */
let looks: ReadonlyMap<string, Look> = new Map();
const picked = new Map<string, Look>();
/** Código de invitado de esta visita, si lo hay (ADR 0035). */
let code: string | null = null;
/** El que ha llegado en el enlace. */
let arrived: string | null = null;
let link: LiveLink | null = null;
let onAir: HeaderOptions['live'] = null;
let header: Header | null = null;
let view: View = savedView();
/** Lo que pasa: inventado o real, según cómo se mire. */
let activity = new Activity([]);
let front = 0;
/** Proyecto que se ha pedido ver en texto desde su oficina, sin cambiar la vista elegida. */
let plain: string | null = null;
/** Las oficinas por dentro: se descargan al entrar en la primera. */
let inside: typeof Inside | null = null;
let live: LiveView | null = null;
/** La ciudad, mientras sea la vista elegida: sigue viva al entrar y salir de una torre. */
let host: CityHost | null = null;
/** Este navegador no puede con la ciudad: se usan las tarjetas sin cambiar la elección. */
let flat = false;
/** Lo que hay montado: para no repintar cuando la dirección cambia pero la pantalla no. */
let current = '';

type Screen =
  | { kind: 'city' }
  | { kind: 'cards' }
  | { kind: 'text'; project: PublicProject | undefined }
  | { kind: 'office'; project: PublicProject };

/** Qué toca enseñar según la dirección (`#proyecto-<id>`) y la vista elegida. */
function screenOf(data: PublicPage): Screen {
  const project = data.projects.find((p) => location.hash === `#${anchorOf(p.id)}`);
  if (view === 'text' || (location.hash && !project)) return { kind: 'text', project };
  const hub = view === 'city' && !flat ? 'city' : 'cards';
  if (!project) return { kind: hub };
  const kind = plain !== project.id && hasOffice(project) ? 'office' : 'text';
  return { kind, project };
}
const keyOf = (screen: Screen) =>
  screen.kind === 'office' ? `office ${screen.project.id}` : screen.kind;

function mount(title: string, next: LiveView | null, ...content: HTMLElement[]): void {
  live?.stop();
  live = next;
  root.lang = locale;
  document.title = title;
  app?.replaceChildren(...content);
  next?.start();
}

const goTo = (hash: string) => history.pushState(null, '', hash || location.pathname);

const optionsFor = (data: PublicPage, project: PublicProject) =>
  looksFor(data.mode, code !== null, project.shows);

/** Lo que dice la cabecera: de un edificio, si se está dentro; si no, de toda la ciudad. */
function lookOn(data: PublicPage, screen: Screen): Pick<HeaderOptions, 'looks' | 'look'> {
  if (screen.kind === 'office') {
    const { all, first } = optionsFor(data, screen.project);
    return { looks: all, look: looks.get(screen.project.id) ?? first };
  }
  const all = data.projects.flatMap((p) => optionsFor(data, p).all);
  return {
    looks: (['live', 'calm', 'sim'] as const).filter((l) => all.includes(l)),
    look: data.projects.length ? (shared(looks.values()) ?? 'mixed') : 'calm',
  };
}

function refreshHeader(): void {
  if (page) header?.refresh(lookOn(page, screenOf(page)).look, onAir);
}

/** Pone cada edificio en lo suyo sin volver a montar nada. */
function tune(): void {
  const data = page;
  if (!data) return;
  const next = new Map(
    data.projects.map((p) => {
      const { first, all } = optionsFor(data, p);
      const mine = picked.get(p.id);
      return [p.id, mine && all.includes(mine) ? mine : first] as const;
    }),
  );
  // Al volver a lo real hay que preguntar otra vez cómo está todo.
  const again = [...next].some(([id, l]) => l === 'live' && looks.get(id) !== 'live');
  looks = next;
  activity.watch(next);
  const real = [...next.values()].includes('live');
  if (again || !real) {
    link?.stop();
    link = null;
  }
  // Sin nada real a la vista no hay conexión de la que avisar; que el código valía, sí se sabe.
  if (!real && onAir && onAir.state !== 'refused') onAir = { ...onAir, state: 'live' };
  if (again && code !== null) connect(data.page.slug, code);
  refreshHeader();
  host?.paint();
  live?.refresh?.();
}

function connect(slug: string, secret: string): void {
  onAir = { mode: 'safe', state: 'connecting' };
  link = new LiveLink({
    slug,
    code: secret,
    onMode: (mode) => {
      if (onAir) onAir = { ...onAir, mode };
    },
    onEvent: (event) => activity.receive(event),
    onCrew: (member) => activity.meet(member),
    onState: (state) => {
      if (state === 'refused') return refuse();
      if (onAir) onAir = { ...onAir, state };
      refreshHeader();
    },
  });
  void link.start();
}

/** El código no vale o lo han anulado: se vuelve a lo que ve cualquiera, y se dice. */
function refuse(): void {
  if (!page) return;
  saveCode(page.page.slug, null);
  code = null;
  onAir = { mode: 'safe', state: 'refused' };
  tune();
  render();
}

function useCode(next: string): void {
  if (!page?.live) return;
  code = next;
  saveCode(page.page.slug, next);
  // Quien trae un código quiere ver lo real, haya mirado antes lo que haya mirado.
  picked.clear();
  // Puede que ya se mirase lo real con otro código: se empieza de cero con este.
  looks = new Map();
  activity.watch(looks);
  tune();
  render();
}

/** Un código que llega en el enlace. Se quita de la dirección en cuanto se lee (ADR 0004). */
function takeCode(): string | null {
  if (!location.hash.startsWith('#k=')) return null;
  const found = codeIn(location.hash);
  history.replaceState(null, '', location.pathname);
  return found;
}

/** Al pie del modo texto, que está siempre a mano: guardar, denunciar y privacidad. */
function pageFooter(data: PublicPage): HTMLElement {
  const { slug, displayName: name } = data.page;
  const s = STRINGS[locale].footer;
  const foot = h('footer', { class: 'page-foot' });
  const report = h('button', { type: 'button' }, s.report);
  report.addEventListener('click', () => {
    void import('./places.ts').then(({ reportDialog }) => {
      const box = reportDialog(slug, locale);
      app?.append(box);
      box.showModal();
    });
  });
  const save = h('button', { type: 'button' });
  const paint = (on: boolean) => {
    save.setAttribute('aria-pressed', String(on));
    save.replaceChildren(on ? s.saved : s.save);
  };
  paint(favourites().some((f) => f.slug === slug));
  save.addEventListener('click', () => paint(toggleFavourite({ slug, name })));
  foot.append(
    save,
    report,
    h('a', { href: '/explorar' }, s.explore),
    h('a', { href: '/privacidad' }, s.privacy),
  );
  return foot;
}

function render(): void {
  const data = page;
  if (!data) return;
  const screen = screenOf(data);
  if (screen.kind === 'office' && !inside) {
    // Mientras tanto se queda lo que hubiera. Si no se puede descargar, queda el texto.
    void import('./inside.ts').then(
      (m) => {
        inside = m;
        render();
      },
      () => {
        plain = screen.project.id;
        render();
      },
    );
    return;
  }
  current = keyOf(screen);
  const inCity = view === 'city' && !flat;
  const { accent, tint, night } = palette(data.page.theme);
  app?.classList.toggle('night', inCity && screen.kind !== 'text');
  if (!inCity) {
    host?.dispose();
    host = null;
  } else if (screen.kind !== 'text') {
    host ??= new CityHost({
      projects: data.projects,
      activity,
      theme: { accent, sky: night, time: data.page.theme.time ?? 'night' },
      cv: holoPages(data.page, locale),
      calm: calm.matches,
    });
  }
  header = headerView({
    locale,
    view: screen.kind === 'text' ? 'text' : inCity ? 'city' : 'cards',
    ...lookOn(data, screen),
    about: screen.kind === 'office' ? screen.project.name : null,
    live: onAir,
    codes: data.live === true,
    onLook: (next) => {
      const those = screen.kind === 'office' ? [screen.project] : data.projects;
      for (const p of those) picked.set(p.id, next);
      tune();
    },
    onCode: () => {
      const box = codeDialog({ locale, slug: data.page.slug, onCode: useCode });
      app?.append(box);
      box.showModal();
    },
    onLocale: () => {
      locale = locale === 'es' ? 'en' : 'es';
      saveLocale(locale);
      // El holograma lleva texto: se monta otra ciudad en el nuevo idioma.
      host?.dispose();
      host = null;
      render();
      document.querySelector<HTMLElement>('.lang')?.focus();
    },
    onView: (next) => {
      view = next;
      saveView(next);
      if (next === 'city') flat = false;
      // De la oficina a su texto se conserva el proyecto; las otras vistas empiezan de cero.
      if (next !== 'text' && location.hash) goTo('');
      render();
      document.querySelector<HTMLElement>('.top [aria-pressed="true"]')?.focus();
    },
  });
  const title = textIn(data.page.title, locale);

  if (screen.kind === 'text') {
    mount(title, null, header.el, textView(data, locale), ...(data.live ? [pageFooter(data)] : []));
    const article = screen.project && document.getElementById(anchorOf(screen.project.id));
    if (article) article.focus();
    else scrollTo(0, 0);
    return;
  }
  const plan =
    screen.kind === 'office'
      ? (inside?.planOf(screen.project, STRINGS[locale].office.you) ?? null)
      : null;
  if (screen.kind === 'office' && inside && plan) {
    const { project } = screen;
    const city = host;
    const index = data.projects.indexOf(project);
    front = index;
    const next = inside.officeView(project, plan, {
      locale,
      calm: calm.matches,
      activity,
      theme: { accent, base: tint },
      from: city ? 'city' : 'cards',
      open: async (options) => {
        if (city) return city.enter(index, options);
        const { openOffice } = await import('@myzum/engine/three');
        return openOffice(options);
      },
      onBack: () => {
        goTo('');
        render();
        document.querySelector<HTMLElement>('.card.front, .enter')?.focus();
      },
      onText: () => {
        plain = project.id;
        render();
      },
    });
    mount(`${project.name} · ${title}`, next, header.el, next.el);
    return;
  }
  const onFront = (i: number) => (front = i);
  const onEnter = (project: PublicProject) => {
    plain = null;
    goTo(`#${anchorOf(project.id)}`);
    render();
  };
  if (screen.kind === 'city' && host) {
    const onFail = () => {
      flat = true;
      render();
    };
    const next = cityView(data, host, { locale, front, activity, onFront, onEnter, onFail });
    mount(title, next, header.el, next.el);
    return;
  }
  const next = cardsView(data, { locale, front, calm: calm.matches, activity, onFront, onEnter });
  mount(title, next, header.el, next.el);
}

/** La portada: entrar o, si ya se está dentro, la cuenta. */
async function home(): Promise<void> {
  const me = await loadMe();
  if (!me) {
    mount(
      STRINGS[locale].error.title,
      null,
      noticeView(locale, () => void home()),
    );
    return;
  }
  const outcome = new URLSearchParams(location.search).get('entrar');
  // El aviso ya se ha leído: que no vuelva al recargar ni al compartir la dirección.
  if (outcome) history.replaceState(null, '', '/');
  const show = (state: Me, why: string | null) => {
    const view = homeView({
      locale,
      me: state,
      outcome: why,
      onLocale: () => {
        locale = locale === 'es' ? 'en' : 'es';
        saveLocale(locale);
        show(state, why);
        document.querySelector<HTMLElement>('.lang')?.focus();
      },
      onSignOut: async (user) => {
        const done = await signOut(user);
        if (done) {
          // En un equipo compartido, lo que no se guardó no se queda.
          dropDraft();
          dropCodes();
          show({ ...state, user: null }, null);
          document.querySelector<HTMLElement>('h1')?.focus();
        }
        return done;
      },
    });
    mount(BRAND, null, view);
  };
  show(me, outcome);
}

/** El editor se descarga aparte: quien solo visita no lo paga. */
async function edit(): Promise<void> {
  const query = new URLSearchParams(location.search);
  // GitHub acaba de dar permiso, en su propia pestaña. Se pasa por la entrada, que no pregunta nada, para
  // leer los datos de esos repos (ADR 0042).
  if (query.has('setup_action')) return location.replace('/auth/login?volver=conectado');
  // Abrir aquí otro editor confundiría: el de verdad está en la otra pestaña.
  if (query.has('conectado')) {
    history.replaceState(null, '', '/editar');
    app?.classList.add('night');
    return mount(
      STRINGS[locale].connected.title,
      null,
      connectedView(locale, () => void edit()),
    );
  }
  const [me, { editorView }, { loadDraft }] = await Promise.all([
    loadMe(),
    import('./edit/editor.ts'),
    import('./edit/api.ts'),
  ]);
  if (me && !me.user) return location.replace('/');
  const loaded = me && (await loadDraft());
  if (!me?.user || !loaded) {
    const again = () => void edit();
    return mount(STRINGS[locale].error.title, null, noticeView(locale, again));
  }
  const view = editorView({
    locale,
    user: me.user,
    local: me.local ?? false,
    publish: me.publish ?? false,
    platform: me.platform ?? false,
    calm: calm.matches,
    loaded,
    onLocale: () => {
      locale = locale === 'es' ? 'en' : 'es';
      root.lang = locale;
      saveLocale(locale);
      return locale;
    },
  });
  app?.classList.add('night');
  mount(BRAND, view, view.el);
}

/** Explorar, privacidad y moderar: también aparte. */
async function place(): Promise<void> {
  const { placeView, PLACE_PATHS } = await import('./places.ts');
  const path = PLACE_PATHS.find((p) => p === location.pathname) ?? PLACE_PATHS[0];
  const onLocale = () => {
    locale = locale === 'es' ? 'en' : 'es';
    saveLocale(locale);
    void place().then(() => document.querySelector<HTMLElement>('.lang')?.focus());
  };
  const { title, el } = await placeView(path, { locale, onLocale });
  mount(title, null, el);
}

async function start(): Promise<void> {
  purgeDraft();
  if (location.pathname === '/') return home();
  if (location.pathname === '/editar') return edit();
  if (['/explorar', '/privacidad', '/moderar'].includes(location.pathname)) return place();
  const slug = slugFromPath(location.pathname);
  // Si la primera carga falla, al reintentar ya no está en la dirección.
  arrived = takeCode() ?? arrived;
  const result = slug ? await loadPage(slug) : ({ ok: false, reason: 'missing' } as const);
  if (!result.ok) {
    const failed = result.reason === 'error';
    const s = failed ? STRINGS[locale].error : STRINGS[locale].missing;
    mount(s.title, null, noticeView(locale, failed ? () => void start() : null));
    return;
  }
  page = result.page;
  activity = new Activity(page.projects.map((p) => p.id));
  if (page.live) {
    code = arrived ?? savedCode(page.page.slug);
    if (arrived) saveCode(page.page.slug, arrived);
    arrived = null;
  }
  tune();
  applyTheme(root.style, palette(page.page.theme));
  render();
}

// Atrás y adelante. Los enlaces internos del modo texto también pasan por aquí, pero ahí el
// navegador ya hace lo correcto: solo se repinta si cambia la pantalla.
addEventListener('popstate', () => {
  const found = takeCode();
  if (found) return useCode(found);
  if (page && keyOf(screenOf(page)) !== current) render();
});
calm.addEventListener('change', () => {
  host?.dispose();
  host = null;
  if (live && page) render();
});

void start();
