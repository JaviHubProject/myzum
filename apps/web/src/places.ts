import './places.css';
import type { Locale, Neighbour, Reported, ReportReason } from '@myzum/shared';
import { loadMe } from './account.ts';
import type { User } from './account.ts';
import { BRAND } from './brand.ts';
import { h, outside } from './dom.ts';
import type { Child } from './dom.ts';
import { favourites, toggleFavourite } from './favourites.ts';
import type { Favourite } from './favourites.ts';
import { PLACES } from './places-strings.ts';
import type { PlacesStrings } from './places-strings.ts';

/** Las pantallas que no son una ciudad: explorar, privacidad y moderar. Se descargan aparte. */
export const PLACE_PATHS = ['/explorar', '/privacidad', '/moderar'] as const;
export type PlacePath = (typeof PLACE_PATHS)[number];

export interface PlaceOptions {
  locale: Locale;
  onLocale: () => void;
}

export async function placeView(
  path: PlacePath,
  o: PlaceOptions,
): Promise<{ title: string; el: HTMLElement }> {
  const s = PLACES[o.locale];
  const [title, content] =
    path === '/explorar'
      ? [s.explore.title, await explore(s)]
      : path === '/moderar'
        ? [s.admin.title, await moderate(s)]
        : [s.privacy.title, await privacy(s)];
  const other = o.locale === 'es' ? 'en' : 'es';
  const lang = h('button', { type: 'button', class: 'lang', lang: other }, other.toUpperCase());
  lang.setAttribute('aria-label', s.otherLanguage);
  lang.addEventListener('click', o.onLocale);
  const el = h(
    'main',
    { class: 'paper' },
    h('div', { class: 'home-top' }, h('a', { class: 'brand', href: '/' }, BRAND), lang),
    h('h1', { tabindex: '-1' }, title),
    ...content,
    h(
      'p',
      { class: 'paper-links' },
      path === '/explorar' ? null : h('a', { href: '/explorar' }, s.explore.title),
      path === '/privacidad' ? null : h('a', { href: '/privacidad' }, s.privacy.title),
    ),
  );
  return { title: `${title} · ${BRAND}`, el };
}

async function load<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(path, { headers: { Accept: 'application/json' } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Botón de estrella, igual en todas partes. */
export function star(page: Favourite, locale: Locale): HTMLButtonElement {
  const s = PLACES[locale].explore;
  const b = h('button', { type: 'button', class: 'star' });
  const paint = (on: boolean) => {
    b.setAttribute('aria-pressed', String(on));
    b.replaceChildren(on ? s.saved : s.save);
  };
  paint(favourites().some((f) => f.slug === page.slug));
  b.setAttribute('aria-label', `${s.save}: ${page.name}`);
  b.addEventListener('click', () => paint(toggleFavourite(page)));
  return b;
}

async function explore(s: PlacesStrings): Promise<Child[]> {
  const found = await load<{ pages: Neighbour[] }>('/api/explore');
  const kept = favourites();
  const known = new Map((found?.pages ?? []).map((p) => [p.slug, p]));
  // Las guardadas, primero; también las que no salen en Explorar.
  const mine = kept.map((f) => known.get(f.slug) ?? { ...f, title: '' });
  const rest = (found?.pages ?? []).filter((p) => !kept.some((f) => f.slug === p.slug));
  const list = (pages: Neighbour[]) =>
    h(
      'ul',
      { class: 'cities', role: 'list' },
      ...pages.map((p) =>
        h(
          'li',
          {},
          h('a', { href: `/p/${p.slug}` }, h('strong', {}, p.name), h('span', {}, p.title)),
          star(p, s.locale),
        ),
      ),
    );
  return [
    h('p', { class: 'home-text' }, s.explore.text),
    ...(mine.length ? [h('h2', {}, s.explore.mine), list(mine)] : []),
    ...(found
      ? rest.length
        ? [h('h2', {}, s.explore.all), list(rest)]
        : [h('p', {}, mine.length ? s.explore.noMore : s.explore.none)]
      : [h('p', { role: 'alert' }, s.explore.failed)]),
  ];
}

async function privacy(s: PlacesStrings): Promise<Child[]> {
  const about = await load<{ operator: { name: string; url: string } | null }>('/api/about');
  const who = about?.operator;
  return [
    h('p', { class: 'home-text' }, s.privacy.text),
    who ? h('p', {}, s.privacy.who, outside(who.url, who.name)) : null,
    ...s.privacy.parts.flatMap(([title, ...lines]) => [
      h('h2', {}, title),
      h('ul', {}, ...lines.map((l) => h('li', {}, l))),
    ]),
  ];
}

/** Para retirar una página que nadie ha denunciado, o que no cabe en la lista. */
function lookUp(user: User, s: PlacesStrings): HTMLElement {
  const input = h('input', { id: 'buscar' });
  input.autocomplete = 'off';
  input.required = true;
  const found = h('div', { role: 'status' });
  const form = h(
    'form',
    { class: 'look-up' },
    h('label', { for: 'buscar' }, s.admin.find),
    input,
    h('button', { type: 'submit' }, s.admin.look),
  );
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    // Vale también la dirección entera, copiada del navegador.
    const slug = input.value.trim().split('/').pop() ?? '';
    void load<Reported>(`/api/admin/pages/${encodeURIComponent(slug)}`).then((p) =>
      found.replaceChildren(
        p
          ? h('ul', { class: 'cities', role: 'list' }, reportedCity(p, user, s))
          : h('p', {}, s.admin.notFound),
      ),
    );
  });
  return h('div', {}, form, found);
}

async function moderate(s: PlacesStrings): Promise<Child[]> {
  const me = await loadMe();
  const found = me?.user?.admin ? await load<{ pages: Reported[] }>('/api/admin/pages') : null;
  const user = me?.user;
  if (!user || !found) return [h('p', { role: 'alert' }, s.admin.closed)];
  return [
    h('p', { class: 'home-text' }, s.admin.text),
    found.pages.length
      ? h(
          'ul',
          { class: 'cities', role: 'list' },
          ...found.pages.map((p) => reportedCity(p, user, s)),
        )
      : h('p', {}, s.admin.none),
    lookUp(user, s),
  ];
}

function reportedCity(p: Reported, user: User, s: PlacesStrings): HTMLElement {
  const why = Object.entries(p.reasons).map(
    ([reason, n]) => `${s.report.reasons[reason as ReportReason]}: ${n}`,
  );
  let { blocked } = p;
  const b = h('button', { type: 'button' });
  const status = h('small', { role: 'status' });
  const paint = () => {
    b.replaceChildren(blocked ? s.admin.restore : s.admin.block);
    status.replaceChildren(blocked ? s.admin.blocked : '');
  };
  paint();
  b.addEventListener('click', () => {
    b.disabled = true;
    void fetch(`/api/admin/pages/${p.slug}/blocked`, {
      method: blocked ? 'DELETE' : 'PUT',
      headers: { 'X-Myzum-CSRF': user.csrf, 'If-Match': `"${p.mark}"` },
    })
      .then((res) => res.ok)
      .catch(() => false)
      .then((done) => {
        b.disabled = false;
        if (!done) return status.replaceChildren(s.admin.failed);
        blocked = !blocked;
        paint();
      });
  });
  return h(
    'li',
    {},
    h(
      'a',
      { href: `/p/${p.slug}` },
      h('strong', {}, `${p.name} (${p.slug})`),
      h('span', {}, why.join(' · ')),
      status,
    ),
    b,
  );
}

/** Denunciar una página: un motivo de una lista, sin texto y sin decir quién es nadie. */
export function reportDialog(slug: string, locale: Locale): HTMLDialogElement {
  const s = PLACES[locale].report;
  const status = h('p', { role: 'status' });
  const reasons = (Object.keys(s.reasons) as ReportReason[]).map((reason) => {
    const b = h('button', { type: 'button' }, s.reasons[reason]);
    b.addEventListener('click', () => {
      for (const x of reasons) x.disabled = true;
      void fetch(`/api/p/${slug}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      })
        .then((res) => res.ok)
        .catch(() => false)
        .then((done) => {
          status.replaceChildren(done ? s.thanks : s.failed);
          if (!done) for (const x of reasons) x.disabled = false;
        });
    });
    return b;
  });
  const close = h('button', { type: 'button' }, s.close);
  const box = h(
    'dialog',
    { class: 'code-box', 'aria-labelledby': 'denunciar-titulo' },
    h(
      'div',
      { class: 'report' },
      h('h2', { id: 'denunciar-titulo' }, s.title),
      h('p', {}, s.text),
      ...reasons,
      status,
      close,
    ),
  );
  close.addEventListener('click', () => box.close());
  box.addEventListener('close', () => box.remove());
  return box;
}
