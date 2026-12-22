import type { OfficeLayout } from '@myzum/engine';
import type { Locale, PublicPage, PublicProject, VisitorMode } from '@myzum/shared';
import { loadMe, signOut } from './account.ts';
import type { Me } from './account.ts';
import { Activity } from './activity.ts';
import { loadPage, slugFromPath } from './api.ts';
import { BRAND } from './brand.ts';
import { cardsView } from './cards-view.ts';
import type { LiveView } from './cards-view.ts';
import { CityHost, cityView } from './city.ts';
import { holoPages } from './cv.ts';
import { headerView } from './header.ts';
import { homeView } from './home-view.ts';
import type { View } from './header.ts';
import { initialLocale, saveLocale, STRINGS, textIn } from './i18n.ts';
import { planOf } from './office.ts';
import { officeView } from './office-view.ts';
import { savedView, saveView } from './prefs.ts';
import { anchorOf, noticeView, textView } from './text-view.ts';
import { applyTheme, palette } from './theme.ts';

const root = document.documentElement;
const app = document.getElementById('app');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let locale: Locale = initialLocale();
let page: PublicPage | null = null;
let mode: VisitorMode = 'safe';
let view: View = savedView();
/** Actividad inventada: solo existe mientras se mira en modo simulación. */
let activity = new Activity([]);
let front = 0;
/** Proyecto que se ha pedido ver en texto desde su oficina, sin cambiar la vista elegida. */
let plain: string | null = null;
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
  | { kind: 'office'; project: PublicProject; plan: OfficeLayout };

/** Qué toca enseñar según la dirección (`#proyecto-<id>`) y la vista elegida. */
function screenOf(data: PublicPage): Screen {
  const project = data.projects.find((p) => location.hash === `#${anchorOf(p.id)}`);
  if (view === 'text' || (location.hash && !project)) return { kind: 'text', project };
  const hub = view === 'city' && !flat ? 'city' : 'cards';
  if (!project) return { kind: hub };
  const plan = plain === project.id ? null : planOf(project);
  return plan ? { kind: 'office', project, plan } : { kind: 'text', project };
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

function render(): void {
  const data = page;
  if (!data) return;
  const screen = screenOf(data);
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
  const header = headerView({
    locale,
    view: screen.kind === 'text' ? 'text' : inCity ? 'city' : 'cards',
    assigned: data.mode,
    mode,
    onMode: (next) => {
      mode = next;
      if (mode === 'sim') activity.start();
      else activity.stop();
      host?.paint();
      live?.refresh?.();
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
    mount(title, null, header, textView(data, locale));
    const article = screen.project && document.getElementById(anchorOf(screen.project.id));
    if (article) article.focus();
    else scrollTo(0, 0);
    return;
  }
  if (screen.kind === 'office') {
    const { project, plan } = screen;
    const city = host;
    const index = data.projects.indexOf(project);
    front = index;
    const next = officeView(project, plan, {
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
    mount(`${project.name} · ${title}`, next, header, next.el);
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
    mount(title, next, header, next.el);
    return;
  }
  const next = cardsView(data, { locale, front, calm: calm.matches, activity, onFront, onEnter });
  mount(title, next, header, next.el);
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

async function start(): Promise<void> {
  if (location.pathname === '/') return home();
  const slug = slugFromPath(location.pathname);
  const result = slug ? await loadPage(slug) : ({ ok: false, reason: 'missing' } as const);
  if (!result.ok) {
    const failed = result.reason === 'error';
    const s = failed ? STRINGS[locale].error : STRINGS[locale].missing;
    mount(s.title, null, noticeView(locale, failed ? () => void start() : null));
    return;
  }
  page = result.page;
  mode = page.mode;
  activity = new Activity(page.projects.map((p) => p.id));
  if (mode === 'sim') activity.start();
  applyTheme(root.style, palette(page.page.theme));
  render();
}

// Atrás y adelante. Los enlaces internos del modo texto también pasan por aquí, pero ahí el
// navegador ya hace lo correcto: solo se repinta si cambia la pantalla.
addEventListener('popstate', () => {
  if (page && keyOf(screenOf(page)) !== current) render();
});
calm.addEventListener('change', () => {
  host?.dispose();
  host = null;
  if (live) render();
});

void start();
