import type { Locale, PublicPage } from '@myzum/shared';
import { loadPage, slugFromPath } from './api.ts';
import { initialLocale, saveLocale, STRINGS, textIn } from './i18n.ts';
import { noticeView, textView } from './text-view.ts';
import { applyTheme, palette } from './theme.ts';

const root = document.documentElement;
const app = document.getElementById('app');
let locale: Locale = initialLocale();

function show(view: HTMLElement, title: string): void {
  root.lang = locale;
  document.title = title;
  app?.replaceChildren(view);
}

function showPage(data: PublicPage): void {
  applyTheme(root.style, palette(data.page.theme));
  const onLocale = () => {
    locale = locale === 'es' ? 'en' : 'es';
    saveLocale(locale);
    showPage(data);
    document.querySelector<HTMLElement>('.lang')?.focus();
  };
  show(textView(data, locale, onLocale), textIn(data.page.title, locale));
}

async function start(): Promise<void> {
  const slug = slugFromPath(location.pathname);
  const result = slug ? await loadPage(slug) : ({ ok: false, reason: 'missing' } as const);
  if (!result.ok) {
    const failed = result.reason === 'error';
    const s = failed ? STRINGS[locale].error : STRINGS[locale].missing;
    show(noticeView(locale, failed ? () => void start() : null), s.title);
    return;
  }
  showPage(result.page);
  // El ancla llega antes que el contenido: hay que ir a ella después de pintar.
  if (location.hash.startsWith('#proyecto-')) {
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }
}

void start();
