import type { Locale } from '@myzum/shared';
import { BRAND } from './brand.ts';
import { h } from './dom.ts';
import { STRINGS } from './i18n.ts';
import type { LinkState } from './live.ts';
import type { Look } from './modes.ts';

export const VIEWS = ['city', 'cards', 'text'] as const;
export type View = (typeof VIEWS)[number];

/** Botones de los que solo uno está pulsado. */
function segmented<T extends string>(
  label: string,
  options: readonly { value: T; text: string }[],
  current: T | null,
  onPick: (value: T) => void,
): { el: HTMLElement; press: (value: T | null) => void } {
  const buttons = options.map(({ value, text }) => {
    const b = h('button', { type: 'button', 'aria-pressed': String(value === current) }, text);
    b.addEventListener('click', () => {
      press(value);
      onPick(value);
    });
    return b;
  });
  const press = (value: T | null) =>
    options.forEach((o, i) => buttons[i]?.setAttribute('aria-pressed', String(o.value === value)));
  const el = h('div', { class: 'seg', role: 'group', 'aria-label': label }, ...buttons);
  return { el, press };
}

export interface HeaderOptions {
  locale: Locale;
  view: View;
  /** Formas de mirar que hay en esta visita. */
  looks: readonly Look[];
  /** `mixed`: cada edificio va a lo suyo. */
  look: Look | 'mixed';
  /** El edificio en el que se está: la elección es solo suya. */
  about: string | null;
  /** Qué se enseña en directo y cómo va la conexión; `null` si no hay código. */
  live: { mode: 'full' | 'safe'; state: LinkState } | null;
  /** Aquí se puede usar un código de invitado. */
  codes: boolean;
  onView: (view: View) => void;
  onLook: (look: Look) => void;
  onLocale: () => void;
  onCode: () => void;
}

export interface Header {
  el: HTMLElement;
  /** Pone al día el aviso sin volver a montar nada: la conexión cambia mientras se mira. */
  refresh: (look: HeaderOptions['look'], live: HeaderOptions['live']) => void;
}

export function headerView(o: HeaderOptions): Header {
  const s = STRINGS[o.locale];
  const explain = (look: HeaderOptions['look'], live: HeaderOptions['live']) => {
    if (look === 'mixed') {
      const cut = live && live.state !== 'live' ? `${s.live[live.state]} ` : '';
      return `${cut}${s.mode.mixed}`;
    }
    if (look === 'live' && live) return s.live[live.state === 'live' ? live.mode : live.state];
    if (live?.state === 'refused')
      return `${s.live.refused} ${s.mode[look === 'sim' ? 'sim' : 'calm']}`;
    // "No sale ningún dato real" solo es verdad si no hay código.
    return look === 'sim' && live ? s.simView : s.mode[look === 'sim' ? 'sim' : 'calm'];
  };
  // En simulación el aviso no se esconde nunca, ni en pantallas pequeñas: `styles.css`.
  // Tampoco que el directo se ha cortado: lo último recibido seguiría pareciendo de ahora.
  const noteClass = (look: HeaderOptions['look'], live: HeaderOptions['live']) =>
    [
      'note',
      look === 'sim' || look === 'mixed' ? 'invented' : look === 'live' ? 'real' : '',
      live && live.state !== 'live' ? 'broken' : '',
    ]
      .filter(Boolean)
      .join(' ');
  const note = h('p', { 'aria-live': 'polite' });
  const modes =
    o.looks.length > 1
      ? segmented(
          o.about === null ? s.visitMode : s.visitModeOf(o.about),
          o.looks.map((value) => ({ value, text: s.lookName[value] })),
          null,
          o.onLook,
        )
      : null;
  const refresh: Header['refresh'] = (look, live) => {
    // Puede no ser lo que se ha pulsado: en la ciudad, algún edificio puede no enseñar lo real.
    modes?.press(look === 'mixed' ? null : look);
    note.setAttribute('class', noteClass(look, live));
    note.replaceChildren(explain(look, live));
  };
  refresh(o.look, o.live);
  const other = o.locale === 'es' ? 'en' : 'es';
  const lang = h(
    'button',
    { type: 'button', class: 'lang', lang: other, 'aria-label': s.otherLanguage },
    other.toUpperCase(),
  );
  lang.addEventListener('click', o.onLocale);
  const code = h('button', { type: 'button', class: 'code' }, s.live.haveCode);
  code.addEventListener('click', o.onCode);

  const el = h(
    'header',
    { class: 'top' },
    // En la plataforma lleva a las demás ciudades; en un sitio personal no hay otras.
    o.codes
      ? h('a', { class: 'brand', href: '/explorar', 'aria-label': s.explore }, BRAND)
      : h('span', { class: 'brand' }, BRAND),
    segmented(
      s.view,
      VIEWS.map((value) => ({ value, text: s.views[value] })),
      o.view,
      o.onView,
    ).el,
    lang,
    h(
      'div',
      { class: 'visit' },
      h(
        'div',
        { class: 'how' },
        modes?.el ?? null,
        o.codes && (!o.live || o.live.state === 'refused') ? code : null,
      ),
      note,
    ),
  );
  return { el, refresh };
}
