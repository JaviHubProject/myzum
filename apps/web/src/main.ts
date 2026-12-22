import type { Locale, PublicPage, VisitorMode } from '@myzum/shared';
import { loadPage, slugFromPath } from './api.ts';
import { cardsView } from './cards-view.ts';
import type { CardsView } from './cards-view.ts';
import { headerView } from './header.ts';
import type { View } from './header.ts';
import { initialLocale, saveLocale, STRINGS, textIn } from './i18n.ts';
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
let cards: CardsView | null = null;

/** Proyecto al que apunta la dirección (`#proyecto-<id>`), si existe. */
const projectInHash = (data: PublicPage) =>
  data.projects.find((p) => location.hash === `#${anchorOf(p.id)}`);

function mount(title: string, ...content: HTMLElement[]): void {
  cards?.stop();
  cards = null;
  root.lang = locale;
  document.title = title;
  app?.replaceChildren(...content);
}

function render(): void {
  const data = page;
  if (!data) return;
  const target = projectInHash(data);
  // Una dirección con proyecto abre ese proyecto, sin cambiar la vista que se eligió.
  const shown: View = location.hash ? 'text' : view;
  const header = headerView({
    locale,
    view: shown,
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
      if (location.hash) history.pushState(null, '', location.pathname);
      render();
      document.querySelector<HTMLElement>('.top [aria-pressed="true"]')?.focus();
    },
  });
  const title = textIn(data.page.title, locale);

  if (shown === 'text') {
    mount(title, header, textView(data, locale));
    const article = target && document.getElementById(anchorOf(target.id));
    if (article) article.focus();
    else scrollTo(0, 0);
    return;
  }
  const next = cardsView(data, {
    locale,
    front,
    calm: calm.matches,
    onFront: (i) => (front = i),
    onEnter: (project) => {
      history.pushState(null, '', `#${anchorOf(project.id)}`);
      render();
    },
  });
  mount(title, header, next.el);
  cards = next;
  next.start();
}

async function start(): Promise<void> {
  const slug = slugFromPath(location.pathname);
  const result = slug ? await loadPage(slug) : ({ ok: false, reason: 'missing' } as const);
  if (!result.ok) {
    const failed = result.reason === 'error';
    const s = failed ? STRINGS[locale].error : STRINGS[locale].missing;
    mount(s.title, noticeView(locale, failed ? () => void start() : null));
    return;
  }
  page = result.page;
  mode = page.mode;
  applyTheme(root.style, palette(page.page.theme));
  render();
}

// Atrás y adelante. Los enlaces internos del modo texto también pasan por aquí, pero ahí
// el navegador ya hace lo correcto: solo se repinta si cambia la vista.
addEventListener('popstate', () => {
  if (!page) return;
  // Cualquier ancla es del modo texto: las tarjetas no tienen.
  const wantsText = view === 'text' || location.hash !== '';
  if (wantsText !== (cards === null)) render();
});
calm.addEventListener('change', () => cards && render());

void start();
