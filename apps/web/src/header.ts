import type { Locale, VisitorMode } from '@myzum/shared';
import { BRAND } from './brand.ts';
import { h } from './dom.ts';
import { STRINGS } from './i18n.ts';
import { allowedModes } from './modes.ts';

export const VIEWS = ['city', 'cards', 'text'] as const;
export type View = (typeof VIEWS)[number];

/** Botones de los que solo uno está pulsado. */
function segmented<T extends string>(
  label: string,
  options: readonly { value: T; text: string }[],
  current: T,
  onPick: (value: T) => void,
): HTMLElement {
  const buttons = options.map(({ value, text }) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(value === current) }, text);
    b.addEventListener('click', () => {
      buttons.forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      onPick(value);
    });
    return b;
  });
  return h('div', { class: 'seg', role: 'group', 'aria-label': label }, ...buttons);
}

export interface HeaderOptions {
  locale: Locale;
  view: View;
  /** Modo que asignó el servidor a esta visita. */
  assigned: VisitorMode;
  /** Modo con el que se está mirando: el asignado o uno con menos detalle. */
  mode: VisitorMode;
  onView: (view: View) => void;
  onMode: (mode: VisitorMode) => void;
  onLocale: () => void;
}

export function headerView(o: HeaderOptions): HTMLElement {
  const s = STRINGS[o.locale];
  const modes = allowedModes(o.assigned);
  // "No sale ningún dato real" solo es verdad si la simulación la asignó el servidor.
  const explain = (mode: VisitorMode) =>
    mode === 'sim' && o.assigned !== 'sim' ? s.simView : s.mode[mode];
  // En simulación el aviso no se esconde nunca, ni en pantallas pequeñas: `styles.css`.
  const noteClass = (mode: VisitorMode) => (mode === 'sim' ? 'note invented' : 'note');
  const note = h('p', { class: noteClass(o.mode), 'aria-live': 'polite' }, explain(o.mode));
  const other = o.locale === 'es' ? 'en' : 'es';
  const lang = h(
    'button',
    { type: 'button', class: 'lang', lang: other, 'aria-label': s.otherLanguage },
    other.toUpperCase(),
  );
  lang.addEventListener('click', o.onLocale);

  return h(
    'header',
    { class: 'top' },
    h('span', { class: 'brand' }, BRAND),
    segmented(
      s.view,
      VIEWS.map((value) => ({ value, text: s.views[value] })),
      o.view,
      o.onView,
    ),
    lang,
    h(
      'div',
      { class: 'visit' },
      modes.length > 1
        ? segmented(
            s.visitMode,
            modes.map((value) => ({ value, text: s.modeName[value] })),
            o.mode,
            (mode) => {
              note.className = noteClass(mode);
              note.replaceChildren(explain(mode));
              o.onMode(mode);
            },
          )
        : null,
      note,
    ),
  );
}
