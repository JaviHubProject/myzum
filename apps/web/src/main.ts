import type { OfficeLayout } from '@myzum/engine';
import type { Locale, PublicPage, PublicProject, VisitorMode } from '@myzum/shared';
import { loadPage, slugFromPath } from './api.ts';
import { cardsView } from './cards-view.ts';
import type { LiveView } from './cards-view.ts';
import { headerView } from './header.ts';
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
let front = 0;
/** Proyecto que se ha pedido ver en texto desde su oficina, sin cambiar la vista elegida. */
let plain: string | null = null;
let live: LiveView | null = null;
/** Lo que hay montado: para no repintar cuando la dirección cambia pero la pantalla no. */
let current = '';

type Screen =
  | { kind: 'cards' }
  | { kind: 'text'; project: PublicProject | undefined }
  | { kind: 'office'; project: PublicProject; plan: OfficeLayout };

/** Qué toca enseñar según la dirección (`#proyecto-<id>`) y la vista elegida. */
function screenOf(data: PublicPage): Screen {
  const project = data.projects.find((p) => location.hash === `#${anchorOf(p.id)}`);
  if (view === 'text' || (location.hash && !project)) return { kind: 'text', project };
  if (!project) return { kind: 'cards' };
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
  const header = headerView({
    locale,
    view: screen.kind === 'text' ? 'text' : 'cards',
    assigned: data.mode,
    mode,
    onMode: (next) => (mode = next),
    onLocale: () => {
      locale = locale === 'es' ? 'en' : 'es';
      saveLocale(locale);
      render();
      document.querySelector<HTMLElement>('.lang')?.focus();
    },
    onView: (next) => {
      view = next;
      saveView(next);
      // De la oficina a su texto se conserva el proyecto; las tarjetas empiezan de cero.
      if (next === 'cards' && location.hash) goTo('');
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
    const { accent, tint } = palette(data.page.theme);
    const next = officeView(project, plan, {
      locale,
      calm: calm.matches,
      theme: { accent, base: tint },
      onBack: () => {
        goTo('');
        render();
        document.querySelector<HTMLElement>('.card.front')?.focus();
      },
      onText: () => {
        plain = project.id;
        render();
      },
    });
    mount(`${project.name} · ${title}`, next, header, next.el);
    return;
  }
  const next = cardsView(data, {
    locale,
    front,
    calm: calm.matches,
    onFront: (i) => (front = i),
    onEnter: (project) => {
      plain = null;
      goTo(`#${anchorOf(project.id)}`);
      render();
    },
  });
  mount(title, next, header, next.el);
}

async function start(): Promise<void> {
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
  applyTheme(root.style, palette(page.page.theme));
  render();
}

// Atrás y adelante. Los enlaces internos del modo texto también pasan por aquí, pero ahí el
// navegador ya hace lo correcto: solo se repinta si cambia la pantalla.
addEventListener('popstate', () => {
  if (page && keyOf(screenOf(page)) !== current) render();
});
calm.addEventListener('change', () => live && render());

void start();
