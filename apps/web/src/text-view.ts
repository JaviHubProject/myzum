import type { Locale, LocalizedText, PublicPage, PublicProject } from '@myzum/shared';
import { cvDownload, cvSection } from './cv.ts';
import { h } from './dom.ts';
import { linkList, stackList } from './extras.ts';
import { langOf, STRINGS, textIn } from './i18n.ts';
import { officeOf } from './office.ts';
import type { RoomView } from './office.ts';

/** Prefijo propio: un id elegido por el dueño nunca choca con los de la web. */
export const anchorOf = (projectId: string): string => `proyecto-${projectId}`;

/** Atributo `lang` solo si el texto no está en el idioma de la interfaz. */
const langAttr = (t: LocalizedText, locale: Locale): { lang: string | null } => {
  const lang = langOf(t, locale);
  return { lang: lang === locale ? null : lang };
};

/** Salas donde nadie tiene puesto: que estén vacías es lo normal. */
const COMMON: ReadonlySet<RoomView['kind']> = new Set(['kitchen', 'reception']);

function roomRow(room: RoomView, locale: Locale): HTMLElement {
  const s = STRINGS[locale];
  return h(
    'li',
    { class: `room room-${room.kind}` },
    h('span', { class: 'room-name', ...langAttr(room.name, locale) }, textIn(room.name, locale)),
    h(
      'span',
      { class: 'room-people' },
      room.agents.length
        ? room.agents.map((a) => `${a.name}, ${s.roles[a.role]}`).join('; ')
        : COMMON.has(room.kind)
          ? s.commonRoom
          : s.emptyRoom,
    ),
  );
}

function projectSection(project: PublicProject, locale: Locale): HTMLElement {
  const rooms = officeOf(project);
  const id = anchorOf(project.id);
  const titleId = `titulo-${project.id}`;
  return h(
    'article',
    { id, class: 'project', tabindex: '-1', 'aria-labelledby': titleId },
    h('h2', { id: titleId }, project.name),
    h(
      'p',
      { class: 'summary', ...langAttr(project.summary, locale) },
      textIn(project.summary, locale),
    ),
    stackList(project.stack, locale),
    linkList(project.links, project.name, locale),
    rooms.length
      ? h('ul', { class: 'rooms', role: 'list' }, ...rooms.map((r) => roomRow(r, locale)))
      : h('p', { class: 'no-office' }, STRINGS[locale].noOffice),
  );
}

/**
 * Modo texto: la página entera como documento, sin 3D ni WebGL. Es la versión accesible y
 * la que queda si lo demás falla, así que cuenta todo lo que cuentan las otras vistas.
 */
export function textView(data: PublicPage, locale: Locale): HTMLElement {
  const s = STRINGS[locale];
  const { page, projects } = data;
  return h(
    'div',
    { class: 'page' },
    h('a', { class: 'skip', href: '#proyectos' }, s.skip),
    h(
      'div',
      { class: 'intro' },
      h('h1', langAttr(page.title, locale), textIn(page.title, locale)),
      page.tagline
        ? h(
            'p',
            { class: 'tagline', ...langAttr(page.tagline, locale) },
            textIn(page.tagline, locale),
          )
        : null,
      projects.length > 1
        ? h(
            'nav',
            { 'aria-label': s.projects },
            h(
              'ul',
              { class: 'index', role: 'list' },
              ...projects.map((p) => h('li', {}, h('a', { href: `#${anchorOf(p.id)}` }, p.name))),
            ),
          )
        : null,
      h('p', { class: 'owner' }, s.pageOf(page.displayName)),
      linkList(page.links, page.displayName, locale),
      cvDownload(page, locale),
    ),
    // Una sola columna para lo que se lee: la otra se queda fija al desplazarse.
    h(
      'div',
      { class: 'reading' },
      cvSection(page, locale),
      h(
        'main',
        { id: 'proyectos', tabindex: '-1' },
        ...(projects.length
          ? projects.map((p) => projectSection(p, locale))
          : [h('p', { class: 'summary' }, s.noProjects)]),
      ),
    ),
  );
}

/** Pantalla de "no existe" o "no se ha podido cargar", con reintento solo si sirve de algo. */
/** Lo que se ve en la pestaña que deja GitHub al dar permiso. */
export function connectedView(locale: Locale, onHere: () => void): HTMLElement {
  const s = STRINGS[locale].connected;
  const here = h('button', { type: 'button' }, s.here);
  here.addEventListener('click', onHere);
  return h('main', { class: 'notice' }, h('h1', {}, s.title), h('p', {}, s.text), here);
}

export function noticeView(locale: Locale, onRetry: (() => void) | null): HTMLElement {
  const s = onRetry ? STRINGS[locale].error : STRINGS[locale].missing;
  const box = h(
    'main',
    { class: 'notice', role: 'alert' },
    h('h1', {}, s.title),
    h('p', {}, s.text),
  );
  if (onRetry) {
    const button = h('button', { type: 'button' }, STRINGS[locale].error.retry);
    button.addEventListener('click', onRetry);
    box.append(button);
  }
  return box;
}
