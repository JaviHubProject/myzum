import type { Locale, PublicPage, PublicProject } from '@myzum/shared';
import type { Activity } from './activity.ts';
import { h, outside } from './dom.ts';
import { STRINGS, textIn } from './i18n.ts';

/** Tipos que ya dicen a dónde van: el servidor exige que la dirección sea de ese servicio. */
const SERVICES: ReadonlySet<string> = new Set(['github', 'gitlab', 'linkedin']);

/** En los demás se enseña el dominio, para que nadie tenga que fiarse del texto. */
const hostOf = (url: string) => /^https:\/\/(?:www\.)?([^/?#]+)/.exec(url)?.[1] ?? '';

type Links = PublicPage['page']['links'] | PublicProject['links'];

/** Enlaces de la página o de un proyecto, o null si no hay. */
export function linkList(links: Links, name: string, locale: Locale): HTMLElement | null {
  if (!links?.length) return null;
  const s = STRINGS[locale];
  return h(
    'ul',
    { class: 'links', role: 'list', 'aria-label': s.linksOf(name) },
    ...links.map((l) =>
      h(
        'li',
        {},
        outside(
          l.url,
          SERVICES.has(l.kind) ? s.links[l.kind] : `${s.links[l.kind]} (${hostOf(l.url)})`,
        ),
      ),
    ),
  );
}

/** Lo primero que busca quien llega: de quién es la página, a qué se dedica y cómo seguir. */
export function aboutOwner(
  page: PublicPage['page'],
  locale: Locale,
  cv: HTMLElement | null,
): HTMLElement {
  return h(
    'div',
    { class: 'about' },
    h(
      'p',
      { class: 'who' },
      h('strong', {}, page.displayName),
      page.tagline ? h('span', {}, textIn(page.tagline, locale)) : null,
    ),
    linkList(page.links, page.displayName, locale),
    cv,
  );
}

/** Tecnologías de un proyecto, o null si no hay. */
export function stackList(stack: PublicProject['stack'], locale: Locale): HTMLElement | null {
  if (!stack?.length) return null;
  return h(
    'ul',
    { class: 'stack', role: 'list', 'aria-label': STRINGS[locale].stack },
    ...stack.map((t) => h('li', {}, t)),
  );
}

/** Punto de color y texto con cómo va un proyecto. Sin actividad, vacío. */
export function paintHealth(
  el: HTMLElement | undefined,
  projectId: string,
  activity: Activity,
  locale: Locale,
): void {
  if (!el) return;
  const on = activity.on(projectId);
  const invented = on && !activity.live(projectId);
  const health = on ? activity.health(projectId) : null;
  const text = health ? STRINGS[locale].sim.health[health] : on ? STRINGS[locale].live.quiet : '';
  const whole = invented ? `${text} · ${STRINGS[locale].sim.made}` : text;
  if (el.textContent === whole) return;
  el.className = health ? `state is-${health}` : 'state';
  el.replaceChildren(whole);
}
