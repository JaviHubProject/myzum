import type { Locale, PublicPage, PublicProject } from '@myzum/shared';
import { h, outside } from './dom.ts';
import { STRINGS } from './i18n.ts';

type Links = PublicPage['page']['links'] | PublicProject['links'];

/** Enlaces de la página o de un proyecto, o null si no hay. */
export function linkList(links: Links, name: string, locale: Locale): HTMLElement | null {
  if (!links?.length) return null;
  const s = STRINGS[locale];
  return h(
    'ul',
    { class: 'links', role: 'list', 'aria-label': s.linksOf(name) },
    ...links.map((l) => h('li', {}, outside(l.url, s.links[l.kind]))),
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
