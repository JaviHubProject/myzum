import type { Locale, PublicPage, PublicProject } from '@myzum/shared';
import type { Activity } from './activity.ts';
import { cvDialog, holoPages } from './cv.ts';
import { cvImage, h } from './dom.ts';
import { linkList, paintHealth } from './extras.ts';
import { langOf, STRINGS, textIn } from './i18n.ts';
import { officeOf } from './office.ts';
import { Ring } from './ring.ts';

/** A partir de estos píxeles, un toque es un arrastre y no una pulsación. */
const DRAG = 6;
const FINISHES = ['tint', 'dark', 'light'] as const;

export interface CardsOptions {
  locale: Locale;
  /** Tarjeta que empieza delante. */
  front: number;
  /** El visitante pide menos movimiento: nada se anima solo. */
  calm: boolean;
  activity: Activity;
  onFront: (index: number) => void;
  onEnter: (project: PublicProject) => void;
}

/** Una vista con vida propia: se arranca al montarla y se para al quitarla. */
export interface LiveView {
  el: HTMLElement;
  start: () => void;
  stop: () => void;
  /** Se ha encendido o apagado la simulación. */
  refresh?: () => void;
}

function card(
  project: PublicProject,
  index: number,
  locale: Locale,
  state: HTMLElement,
): HTMLButtonElement {
  const s = STRINGS[locale];
  const rooms = officeOf(project);
  const agents = rooms.reduce((n, r) => n + r.agents.length, 0);
  const summaryLang = langOf(project.summary, locale);
  return h(
    'button',
    { type: 'button', class: `card ${FINISHES[index % FINISHES.length] ?? 'tint'}` },
    state,
    h('span', { class: 'card-name' }, project.name),
    h(
      'span',
      { class: 'card-text', lang: summaryLang === locale ? null : summaryLang },
      textIn(project.summary, locale),
    ),
    project.stack?.length ? h('span', { class: 'card-stack' }, project.stack.join(' · ')) : null,
    // El plano de la oficina en pequeño: un cuadro por sala, con el color de su suelo.
    h(
      'span',
      { class: rooms.length < 5 ? 'plan plan-row' : 'plan', 'aria-hidden': 'true' },
      ...rooms.map((r) => h('span', { class: `floor room-${r.kind}` })),
    ),
    h('span', { class: 'card-foot' }, rooms.length ? s.size(rooms.length, agents) : s.noOffice),
  );
}

/** Vista de tarjetas: un anillo en CSS 3D, sin WebGL (ADR 0024). */
export function cardsView(data: PublicPage, o: CardsOptions): LiveView {
  const s = STRINGS[o.locale];
  const { projects } = data;
  const ring = new Ring(projects.length, o.front);
  const states = projects.map(() => h('span', { class: 'state' }));
  const cards = projects.map((p, i) =>
    card(p, i, o.locale, states[i] ?? h('span', { class: 'state' })),
  );
  /** Cómo va cada proyecto, solo en simulación. */
  function refresh(): void {
    projects.forEach((p, i) => paintHealth(states[i], p.id, o.activity, o.locale));
  }
  const names = projects.map((p) => h('button', { type: 'button' }, p.name));
  // El proyector, en el eje del anillo: una hoja que gira sobre sí misma, encima de las tarjetas.
  const cv = cvDialog(data.page, o.locale);
  const pages = holoPages(data.page, o.locale);
  const faces = pages.map((page, i) =>
    'image' in page
      ? h('div', { class: 'holo sheet' }, cvImage(data.page.slug, i + 1, ''))
      : h(
          'div',
          { class: 'holo' },
          h('strong', {}, page.title),
          ...page.lines.map((l) => h('p', {}, l)),
        ),
  );
  const holos = h('div', { class: 'holos' }, ...faces);
  let shown = 0;
  const turnTo = (i: number) => {
    shown = i % faces.length;
    faces.forEach((f, n) => (f.hidden = n !== shown));
  };
  turnTo(0);
  // Cada media vuelta acaba de canto: ahí se cambia de página sin que se note.
  holos.addEventListener('animationiteration', () => turnTo(shown + 1));
  const projector = h(
    'div',
    { class: 'projector', 'aria-hidden': 'true' },
    h('div', { class: 'beam' }),
    holos,
  );
  const world = h('div', { class: 'world' }, projector, ...cards);
  const stage = h('div', { class: 'stage', role: 'group', 'aria-label': s.projects }, world);
  const list = h('ul', { role: 'list' }, ...names.map((b) => h('li', {}, b)));
  const nav = h('nav', { class: 'names', 'aria-label': s.projects }, list);
  const pause = h('button', { type: 'button', class: 'pause' }, s.pause);
  const moves = !o.calm && projects.length > 1;
  const el = h(
    'main',
    { class: 'lobby' },
    h('h1', { class: 'lobby-title' }, textIn(data.page.title, o.locale)),
    h(
      'div',
      { class: 'about' },
      linkList(data.page.links, data.page.displayName, o.locale),
      cv?.button ?? null,
    ),
    projects.length ? stage : h('p', { class: 'notice' }, s.noProjects),
    projects.length
      ? h('p', { class: 'tip' }, projects.length > 1 ? s.tip : s.tipOne, moves ? pause : null)
      : null,
    projects.length > 1 ? nav : null,
    cv?.dialog ?? null,
  );

  let radius = 0;
  let front = -1;
  let paused = false;
  let moved = 0;
  let frame = 0;
  let drawn = '';
  let before = 0;
  let listeners = new AbortController();

  function measure(): void {
    // Sin alto para el proyector (un móvil apaisado), las tarjetas se quedan con todo.
    const lit = stage.clientHeight > 320;
    stage.classList.toggle('lit', lit);
    const height = Math.max(190, Math.min(390, stage.clientHeight * (lit ? 0.5 : 0.84)));
    const width = Math.min(height / 1.3, stage.clientWidth * 0.62);
    // El radio crece con el número de tarjetas para que nunca se pisen.
    const gap = width * 1.16;
    radius = Math.max(width * 1.7, gap / (2 * Math.tan((ring.step * Math.PI) / 360)));
    radius = Math.min(radius, ring.n > 6 ? Infinity : stage.clientWidth * 0.42 + 60);
    world.style.setProperty('--w', `${width}px`);
    cards.forEach((c, i) => {
      c.style.transform = `translate(-50%, -50%) rotateY(${i * ring.step}deg) translateZ(${radius}px)`;
    });
  }

  /** En un anillo grande, las de los lados y detrás no caben en pantalla: ni se pintan. */
  const hidden = (i: number) => ring.n > 12 && Math.abs(ring.angleOf(i)) > 80;

  function draw(): void {
    // Parado no se toca el DOM: sin gasto de batería mientras se lee.
    const now = `${ring.rot} ${ring.tilt} ${radius}`;
    if (now === drawn) return;
    drawn = now;
    const t = (ring.tilt * Math.PI) / 180;
    // Se recoloca el anillo para que la tarjeta de delante siga en el centro al inclinarlo.
    world.style.transform =
      `translateY(${-radius * Math.sin(t)}px) translateZ(${-radius * Math.cos(t)}px) ` +
      `rotateX(${-ring.tilt}deg) rotateY(${-ring.rot}deg)`;
    // El haz y la hoja no giran con el anillo: miran siempre a quien los ve.
    projector.style.transform = `rotateY(${ring.rot}deg)`;
    cards.forEach((c, i) => {
      const a = Math.abs(ring.angleOf(i));
      const near = (Math.cos((a * Math.PI) / 180) + 1) / 2;
      c.style.opacity = (0.3 + 0.7 * near).toFixed(3);
      c.style.visibility = hidden(i) ? 'hidden' : 'visible';
    });
    if (ring.front === front) return;
    front = ring.front;
    cards.forEach((c, i) => {
      c.classList.toggle('front', i === front);
      c.tabIndex = i === front ? 0 : -1;
    });
    names.forEach((b, i) => b.setAttribute('aria-current', String(i === front)));
    const name = names[front];
    if (name) {
      const left = name.offsetLeft - (list.clientWidth - name.offsetWidth) / 2;
      list.scrollTo({ left, behavior: o.calm ? 'auto' : 'smooth' });
    }
    o.onFront(front);
  }

  function loop(now: number): void {
    const dt = Math.min(0.05, (now - before) / 1000);
    before = now;
    // Quieto mientras alguien lo usa con el teclado: el foco no debe irse de viaje.
    const spin = !paused && !el.contains(document.querySelector(':focus-visible'));
    ring.tick(dt, { spin, calm: o.calm });
    draw();
    frame = requestAnimationFrame(loop);
  }

  /**
   * Tarjeta bajo el puntero: de las que se ven, la más cercana al frente. Se mide
   * su sitio en pantalla en vez de usar el destino del evento o `elementsFromPoint`: con el
   * anillo inclinado, Chrome le da el clic al fondo o a una tarjeta de detrás.
   */
  function cardAt(x: number, y: number): number {
    const depth = (i: number) => Math.abs(ring.angleOf(i));
    const hits = cards.flatMap((c, i) => {
      const r = c.getBoundingClientRect();
      const inside = x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
      return inside && !hidden(i) ? [i] : [];
    });
    return hits.sort((p, q) => depth(p) - depth(q))[0] ?? -1;
  }

  /** De canto la hoja casi no tiene ancho: cuenta el sitio que ocupa de frente. */
  const onHolo = (x: number, y: number) => {
    const r = faces[shown]?.getBoundingClientRect();
    if (!r?.height) return false;
    return Math.abs(x - (r.left + r.right) / 2) < r.height * 0.36 && y >= r.top && y <= r.bottom;
  };

  stage.addEventListener('click', (e) => {
    const pointer = e.detail > 0;
    // Solo con puntero: tras un arrastre, el teclado tiene que seguir abriendo tarjetas.
    if (pointer && moved > DRAG) return;
    const i = pointer
      ? cardAt(e.clientX, e.clientY)
      : cards.findIndex((c) => c === document.activeElement);
    const project = projects[i];
    if (!project) {
      if (pointer && cv && onHolo(e.clientX, e.clientY)) cv.open();
      return;
    }
    // La primera pulsación trae la tarjeta; con teclado ya está delante.
    if (pointer && i !== ring.front) ring.to(i);
    else o.onEnter(project);
  });
  names.forEach((b, i) => b.addEventListener('click', () => ring.to(i)));
  pause.addEventListener('click', () => {
    paused = !paused;
    pause.replaceChildren(paused ? s.resume : s.pause);
  });
  stage.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    const lean = { ArrowUp: 6, ArrowDown: -6 }[e.key];
    const edge = { Home: 0, End: projects.length - 1 }[e.key];
    if (step === undefined && lean === undefined && edge === undefined) return;
    e.preventDefault();
    if (lean !== undefined) return ring.lean(lean);
    const next = step === undefined ? (edge ?? 0) : ring.move(step);
    if (step === undefined) ring.to(next);
    cards[next]?.focus({ preventScroll: true });
  });

  let unlisten: () => void = () => undefined;
  function start(): void {
    refresh();
    unlisten = o.activity.listen(refresh);
    listeners = new AbortController();
    const { signal } = listeners;
    let x = 0;
    let y = 0;
    let pointer: number | null = null;
    stage.addEventListener(
      'pointerdown',
      (e) => {
        if (pointer !== null || e.button !== 0) return;
        pointer = e.pointerId;
        [x, y, moved] = [e.clientX, e.clientY, 0];
      },
      { signal },
    );
    addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerId !== pointer) return;
        const [dx, dy] = [e.clientX - x, e.clientY - y];
        const was = moved;
        moved = Math.max(moved, Math.hypot(dx, dy));
        if (moved <= DRAG) return;
        if (was <= DRAG) ring.grab();
        ring.drag(dx, dy);
      },
      { signal },
    );
    const end = (e: PointerEvent) => {
      if (e.pointerId !== pointer) return;
      pointer = null;
      ring.drop();
    };
    addEventListener('pointerup', end, { signal });
    addEventListener('pointercancel', end, { signal });
    addEventListener(
      'resize',
      () => {
        measure();
      },
      { signal },
    );
    measure();
    draw();
    before = performance.now();
    frame = requestAnimationFrame(loop);
  }

  function stop(): void {
    unlisten();
    listeners.abort();
    cancelAnimationFrame(frame);
  }

  return projects.length
    ? { el, start, stop, refresh }
    : { el, start: () => undefined, stop: () => undefined };
}
