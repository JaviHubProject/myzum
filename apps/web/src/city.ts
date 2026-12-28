import type { CityView, HoloPage, OfficeOptions, OfficeView } from '@myzum/engine/three';
import type { CityTime, Locale, PublicPage, PublicProject } from '@myzum/shared';
import type { Activity } from './activity.ts';
import type { LiveView } from './cards-view.ts';
import { cvDialog } from './cv.ts';
import { h } from './dom.ts';
import { aboutOwner, linkList, paintHealth, stackList } from './extras.ts';
import { moveScene } from './gestures.ts';
import { langOf, STRINGS, textIn } from './i18n.ts';

export interface HostOptions {
  /** Los proyectos, en el orden de las torres. */
  projects: readonly Pick<PublicProject, 'id' | 'tower'>[];
  activity: Activity;
  theme: { accent: string; sky: string; time: CityTime };
  /** Lo que enseña el proyector, ya en el idioma de quien mira. */
  cv: readonly HoloPage[];
  calm: boolean;
}

/**
 * La ciudad sigue montada al entrar en una torre y al salir: es la misma escena y la misma
 * cámara, y por eso el zoom no tiene cortes (ADR 0024). Esto la guarda entre pantallas.
 */
export class CityHost {
  readonly #options: HostOptions;
  #opening: Promise<CityView> | null = null;
  #closed = false;
  #unlisten: () => void = () => undefined;
  onFrame: () => void = () => undefined;
  #city: CityView | null = null;

  constructor(options: HostOptions) {
    this.#options = options;
  }

  /** Filo de cada torre. También con una abierta: las vecinas se siguen viendo. */
  readonly paint = (): void => {
    const { projects, activity } = this.#options;
    projects.forEach(({ id }, i) =>
      this.#city?.light(i, activity.on(id) ? (activity.health(id) ?? 'idle') : 'idle'),
    );
  };

  open(): Promise<CityView> {
    this.#opening ??= import('@myzum/engine/three').then(({ openCity }) => {
      const { projects, theme, calm, activity, cv } = this.#options;
      const onFrame = () => this.onFrame();
      const city = openCity({
        towers: projects.map((p) => p.tower ?? {}),
        theme,
        cv,
        calm,
        onFrame,
      });
      if (this.#closed) city.dispose();
      else {
        this.#city = city;
        this.#unlisten = activity.listen(this.paint);
        this.paint();
        city.start();
      }
      return city;
    });
    return this.#opening;
  }

  /** Entra en la oficina de una torre. */
  async enter(index: number, options: OfficeOptions): Promise<OfficeView> {
    const city = await this.open();
    return city.enter(index, options);
  }

  dispose(): void {
    this.#closed = true;
    this.#unlisten();
    void this.#opening?.then(
      (city) => city.dispose(),
      () => undefined,
    );
  }
}

export interface CityViewOptions {
  locale: Locale;
  /** Proyecto destacado al empezar. */
  front: number;
  activity: Activity;
  onFront: (index: number) => void;
  onEnter: (project: PublicProject) => void;
  /** Este navegador no puede con la ciudad. */
  onFail: () => void;
}

/** El lobby de la ciudad: las torres, sus nombres y la ficha del proyecto elegido. */
export function cityView(data: PublicPage, host: CityHost, o: CityViewOptions): LiveView {
  const s = STRINGS[o.locale];
  const { projects } = data;
  const gestures = new AbortController();
  let observer: ResizeObserver | null = null;
  let city: CityView | null = null;
  let closed = false;
  let chosen = Math.min(o.front, projects.length - 1);
  let hovered = -1;

  const tags = projects.map((p, i) => {
    const el = h('button', { type: 'button', class: 'tag', tabindex: '-1' }, p.name);
    el.setAttribute('data-made', s.sim.made);
    el.addEventListener('click', () => o.onEnter(p));
    el.addEventListener('pointerenter', () => glow(i));
    return el;
  });
  const labels = h('div', { class: 'labels', 'aria-hidden': 'true' }, ...tags);
  const status = h('p', { class: 'status', role: 'status' }, s.city.loading);
  const scene = h(
    'div',
    { class: 'scene', role: 'group', tabindex: '0', 'aria-label': s.city.scene },
    labels,
    status,
  );

  const name = h('h2', {});
  const summary = h('p', {});
  const extras = h('div', { class: 'extras' });
  const enter = h('button', { type: 'button', class: 'enter' }, s.city.enter);
  enter.addEventListener('click', () => {
    const p = projects[chosen];
    if (p) o.onEnter(p);
  });
  const state = h('p', { class: 'state' });
  const card = h(
    'div',
    { class: 'chosen', 'aria-live': 'polite' },
    state,
    name,
    summary,
    extras,
    enter,
  );

  const names = projects.map((p, i) => {
    const b = h('button', { type: 'button' }, p.name);
    b.addEventListener('click', () => choose(i));
    return b;
  });
  const list = h('ul', { role: 'list' }, ...names.map((b) => h('li', {}, b)));
  const nav = h('nav', { class: 'names', 'aria-label': s.projects }, list);
  const cv = cvDialog(data.page, o.locale);
  const heading = h(
    'div',
    { class: 'heading' },
    h('h1', { class: 'lobby-title' }, textIn(data.page.title, o.locale)),
    aboutOwner(data.page, o.locale, cv?.button ?? null),
  );
  const el = h(
    'main',
    { class: 'city' },
    scene,
    heading,
    projects.length ? card : h('p', { class: 'notice' }, s.noProjects),
    h('p', { class: 'tip' }, s.city.tip),
    cv?.dialog ?? null,
    projects.length > 1 ? nav : null,
  );

  function choose(i: number): void {
    const p = projects[i];
    if (!p) return;
    chosen = i;
    o.onFront(i);
    name.replaceChildren(p.name);
    summary.replaceChildren(textIn(p.summary, o.locale));
    summary.lang = langOf(p.summary, o.locale);
    extras.replaceChildren(
      ...[stackList(p.stack, o.locale), linkList(p.links, p.name, o.locale)].filter(
        (x) => x !== null,
      ),
    );
    names.forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
    const b = names[i];
    if (b) list.scrollTo({ left: b.offsetLeft - (list.clientWidth - b.offsetWidth) / 2 });
    glow(-1);
    refresh();
  }

  /** Ilumina la torre bajo el puntero o, si no hay, la elegida. */
  function glow(i: number): void {
    hovered = i;
    const lit = i < 0 ? chosen : i;
    tags.forEach((t, k) => t.classList.toggle('on', k === lit));
    scene.classList.toggle('over', i >= 0);
    city?.select(lit);
  }

  /** Estado del proyecto elegido. Los filos de las torres los pinta `host`. */
  let unlisten: () => void = () => undefined;
  function refresh(): void {
    // Con edificios reales y simulados a la vez, el filo de una torre no basta: su nombre lo dice.
    const made = projects.map((p) => o.activity.on(p.id) && !o.activity.live(p.id));
    const mixed = made.includes(true) && made.includes(false);
    tags.forEach((t, i) => t.classList.toggle('made', mixed && made[i] === true));
    paintHealth(state, projects[chosen]?.id ?? '', o.activity, o.locale);
  }

  /** Coloca los nombres y esconde los que pisarían a otro: manda el elegido. */
  function onFrame(): void {
    if (!city) return;
    const view = city;
    const { clientWidth: w } = scene;
    const lit = hovered < 0 ? chosen : hovered;
    const placed: { x: number; y: number; w: number }[] = [];
    const order = projects.map((_, i) => i).sort((a, b) => Number(b === lit) - Number(a === lit));
    for (const i of order) {
      const tag = tags[i];
      const p = view.towerPoint(i);
      if (!tag) continue;
      const width = (projects[i]?.name.length ?? 8) * 8 + 24;
      const clash = placed.some(
        (q) => Math.abs(q.x - p.x) < (q.w + width) / 2 && Math.abs(q.y - p.y) < 30,
      );
      const out = p.x < 0 || p.x > w || p.y < 0;
      tag.style.visibility = clash || out ? 'hidden' : 'visible';
      if (clash || out) continue;
      placed.push({ ...p, w: width });
      tag.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
    }
  }

  async function open(): Promise<void> {
    const view = await host.open();
    if (closed) return;
    city = view;
    scene.prepend(view.canvas);
    status.remove();
    el.classList.add('ready');
    const fit = () => {
      const [w, tall] = [scene.clientWidth, scene.clientHeight];
      const narrow = w < 768 && tall > w;
      const short = tall < 560;
      view.resize(w, tall, {
        // En vertical, la ciudad va entre el título y la ficha, con sitio para los nombres.
        top: narrow ? heading.offsetTop + heading.offsetHeight + 34 : short ? 74 : 100,
        bottom: narrow ? tall - card.offsetTop : 60,
        left: narrow ? 0 : short ? w * 0.3 : Math.min(320, w * 0.2),
      });
    };
    observer = new ResizeObserver(fit);
    observer.observe(scene);
    fit();
    host.onFrame = onFrame;
    moveScene(
      scene,
      {
        drag: view.drag,
        zoom: view.zoom,
        hover: (x, y) => {
          const i = view.pick(x, y);
          if (i !== hovered) glow(i);
          scene.classList.toggle('over', i >= 0 || (cv !== null && view.pickProjector(x, y)));
        },
        tap: (x, y) => {
          const p = projects[view.pick(x, y)];
          if (p) o.onEnter(p);
          else if (cv && view.pickProjector(x, y)) cv.open();
        },
        key: (key) => {
          const p = projects[chosen];
          if (key !== 'Enter' || !p) return false;
          o.onEnter(p);
          return true;
        },
      },
      gestures.signal,
    );
    choose(chosen);
    refresh();
  }

  return {
    el,
    refresh,
    start: () => {
      choose(chosen);
      unlisten = o.activity.listen(refresh);
      open().catch(() => {
        if (!closed) o.onFail();
      });
    },
    stop: () => {
      closed = true;
      unlisten();
      gestures.abort();
      observer?.disconnect();
      host.onFrame = () => undefined;
    },
  };
}
