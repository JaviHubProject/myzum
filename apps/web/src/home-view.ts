import type { Locale } from '@myzum/shared';
import type { Me, User } from './account.ts';
import { BRAND } from './brand.ts';
import { h } from './dom.ts';
import { STRINGS } from './i18n.ts';

export interface HomeOptions {
  locale: Locale;
  me: Me;
  /** Cómo ha acabado el último intento de entrar: `?entrar=` de la dirección. */
  outcome: string | null;
  onLocale: () => void;
  /** Devuelve si se ha podido salir. */
  onSignOut: (user: User) => Promise<boolean>;
}

/** Portada: qué es Myzum y cómo entrar; y, cuando ya se está dentro, la cuenta. */
export function homeView(o: HomeOptions): HTMLElement {
  const s = STRINGS[o.locale].home;
  const { user, canSignIn } = o.me;
  // Solo textos nuestros: lo que venga en la dirección elige uno, nunca se enseña.
  const outcomes: Record<string, string> = {
    invitacion: s.notInvited,
    completo: s.full,
    error: s.failed,
  };
  const why = Object.hasOwn(outcomes, o.outcome ?? '') ? outcomes[o.outcome ?? ''] : null;
  const status = h(
    'p',
    { class: 'home-status', role: 'status' },
    (user ? (user.blocked ? s.blocked : null) : why) ?? null,
  );

  const other = o.locale === 'es' ? 'en' : 'es';
  const lang = h(
    'button',
    { type: 'button', class: 'lang', lang: other, 'aria-label': STRINGS[o.locale].otherLanguage },
    other.toUpperCase(),
  );
  lang.addEventListener('click', o.onLocale);

  const actions: HTMLElement[] = [];
  if (user) {
    actions.push(h('a', { class: 'main', href: '/editar' }, user.slug ? s.edit : s.create));
    if (user.admin) actions.push(h('a', { href: '/moderar' }, s.moderate));
    if (user.slug && !user.blocked) actions.push(h('a', { href: `/p/${user.slug}` }, s.myCity));
    const out = h('button', { type: 'button' }, s.signOut);
    out.addEventListener('click', () => {
      out.disabled = true;
      void o.onSignOut(user).then((done) => {
        out.disabled = false;
        if (!done) status.replaceChildren(s.stillIn);
      });
    });
    actions.push(out);
  } else if (canSignIn) {
    actions.push(h('a', { class: 'main', href: '/auth/login' }, s.signIn));
  }

  return h(
    'main',
    { class: 'home' },
    h('div', { class: 'home-top' }, h('span', { class: 'brand' }, BRAND), lang),
    h('h1', { tabindex: '-1' }, user ? s.hello(user.login) : s.title),
    h(
      'p',
      { class: 'home-text' },
      user ? (user.blocked ? '' : user.slug ? s.ready : s.noCity) : s.text,
    ),
    status,
    h('div', { class: 'home-actions' }, ...actions),
    user ? null : h('p', { class: 'home-note' }, canSignIn ? s.privacy : s.closed),
    canSignIn
      ? h(
          'p',
          { class: 'home-links' },
          h('a', { href: '/explorar' }, STRINGS[o.locale].footer.explore),
          h('a', { href: '/privacidad' }, STRINGS[o.locale].footer.privacy),
        )
      : null,
  );
}
