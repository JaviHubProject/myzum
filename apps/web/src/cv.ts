import type { HoloPage } from '@myzum/engine/three';
import type { Locale, LocalizedText, PublicPage } from '@myzum/shared';
import { cvImage, cvUrl, h } from './dom.ts';
import { langOf, STRINGS, textIn } from './i18n.ts';

type Page = PublicPage['page'];

const lang = (t: LocalizedText, locale: Locale) => {
  const own = langOf(t, locale);
  return { lang: own === locale ? null : own };
};

/** `2022-10` → "oct 2022". Un año solo se queda igual. */
export function dateText(date: string, locale: Locale): string {
  const [year = '', month] = date.split('-');
  if (!month) return year;
  const name = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  return `${name.format(Date.UTC(2000, Number(month) - 1, 1))} ${year}`;
}

const span = (from: string, to: string | undefined, locale: Locale) =>
  `${dateText(from, locale)} – ${to ? dateText(to, locale) : STRINGS[locale].cv.now}`;

/** Páginas del CV en PDF: 1, 2… */
const sheets = (page: Page) => Array.from({ length: page.cvFile?.pages ?? 0 }, (_, i) => i + 1);

/**
 * Las caras del holograma: el CV de verdad si hay PDF; si no, lo escrito; y sin CV, quién eres y de
 * qué va la página. Nunca está vacío.
 */
export function holoPages(page: Page, locale: Locale): HoloPage[] {
  const s = STRINGS[locale].cv;
  const { cv } = page;
  if (page.cvFile) return sheets(page).map((n) => ({ image: cvUrl(page.slug, n) }));
  const intro = [cv?.headline, cv?.about ?? page.tagline].flatMap((t) =>
    t ? [textIn(t, locale)] : [],
  );
  const pages: HoloPage[] = [{ title: page.displayName, lines: intro }];
  if (cv?.experience?.length) {
    const lines = cv.experience.map(
      (e) => `${textIn(e.role, locale)} · ${e.place} · ${span(e.from, e.to, locale)}`,
    );
    pages.push({ title: s.experience, lines });
  }
  const learnt = [
    ...(cv?.skills?.length ? [cv.skills.join(' · ')] : []),
    ...(cv?.education ?? []).map((e) => `${textIn(e.title, locale)} · ${e.place}`),
  ];
  if (learnt.length)
    pages.push({ title: cv?.skills?.length ? s.skills : s.education, lines: learnt });
  return pages;
}

/** El CV entero, para leerlo: en el modo texto y en la ficha que abre el proyector. */
export function cvSection(page: Page, locale: Locale): HTMLElement | null {
  const { cv } = page;
  if (!cv || !Object.values(cv).some((v) => !Array.isArray(v) || v.length)) return null;
  const s = STRINGS[locale].cv;
  const line = (t: LocalizedText | undefined, cls: string) =>
    t ? h('p', { class: cls, ...lang(t, locale) }, textIn(t, locale)) : null;
  const list = (title: string, items: HTMLElement[]) =>
    items.length ? [h('h3', {}, title), h('ul', { class: 'cv-list', role: 'list' }, ...items)] : [];
  return h(
    'section',
    { class: 'cv', 'aria-labelledby': 'cv-titulo' },
    h('h2', { id: 'cv-titulo' }, page.displayName),
    line(cv.headline, 'cv-headline'),
    line(cv.about, 'cv-about'),
    ...list(
      s.experience,
      (cv.experience ?? []).map((e) =>
        h(
          'li',
          {},
          h('strong', lang(e.role, locale), textIn(e.role, locale)),
          h('span', {}, `${e.place}, ${span(e.from, e.to, locale)}`),
          line(e.text, 'cv-text'),
        ),
      ),
    ),
    ...list(
      s.education,
      (cv.education ?? []).map((e) =>
        h(
          'li',
          {},
          h('strong', lang(e.title, locale), textIn(e.title, locale)),
          h('span', {}, e.year ? `${e.place}, ${dateText(e.year, locale)}` : e.place),
        ),
      ),
    ),
    ...(cv.skills?.length
      ? [
          h('h3', {}, s.skills),
          h('ul', { class: 'cv-skills', role: 'list' }, ...cv.skills.map((k) => h('li', {}, k))),
        ]
      : []),
  );
}

/** Enlace para bajarse el PDF, o null si no hay. */
export function cvDownload(page: Page, locale: Locale): HTMLElement | null {
  if (!page.cvFile) return null;
  return h('a', { class: 'cv-download', href: cvUrl(page.slug) }, STRINGS[locale].cv.download);
}

/** Botón y ficha del CV para las vistas con proyector. Null si no hay CV que leer. */
export function cvDialog(
  page: Page,
  locale: Locale,
): { button: HTMLElement; dialog: HTMLElement; open: () => void } | null {
  const s = STRINGS[locale].cv;
  // Con PDF se lee el PDF. Lo escrito, si lo hay, queda en el modo texto.
  const section = page.cvFile
    ? h(
        'section',
        { class: 'cv-sheets', 'aria-labelledby': 'cv-titulo' },
        h('h2', { id: 'cv-titulo' }, s.of(page.displayName)),
        h('p', { class: 'cv-hint' }, s.zoom),
        ...sheets(page).map((n) => {
          const img = cvImage(page.slug, n, s.sheet(n, page.displayName));
          const zoom = h('button', { type: 'button', 'aria-pressed': 'false' }, img);
          zoom.addEventListener('click', () => {
            const big = zoom.getAttribute('aria-pressed') !== 'true';
            zoom.setAttribute('aria-pressed', String(big));
          });
          return h('div', { class: 'cv-sheet' }, zoom);
        }),
      )
    : cvSection(page, locale);
  if (!section) return null;
  const close = h('button', { type: 'button', class: 'cv-close' }, s.close);
  const bar = h('div', { class: 'cv-bar' }, cvDownload(page, locale), close);
  const dialog = h('dialog', { class: 'cv-box', 'aria-labelledby': 'cv-titulo' }, bar, section);
  // `showModal` atrapa el foco, cierra con Escape y lo devuelve al salir.
  const open = () => {
    if (!dialog.open) dialog.showModal();
  };
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  const button = h('button', { type: 'button', class: 'cv-open' }, s.open);
  button.addEventListener('click', open);
  return { button, dialog, open };
}
