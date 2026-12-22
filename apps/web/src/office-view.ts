import type { OfficeLayout } from '@myzum/engine';
import type { OfficeView, ScreenPoint } from '@myzum/engine/three';
import type { Locale, PublicProject } from '@myzum/shared';
import type { LiveView } from './cards-view.ts';
import { h } from './dom.ts';
import { langOf, STRINGS, textIn } from './i18n.ts';
import { officeOf } from './office.ts';

/** Modelos del preset, los que genera `pnpm assets:build`. */
const ASSETS = '/assets/kenney/web-app/';
const DRAG = 6;

/** Si dos salas quedan tan juntas que sus carteles se pisarían: en un móvil, de lejos. */
export function crowded(points: readonly (ScreenPoint | null)[]): boolean {
  const all = points.filter((p) => p !== null);
  return all.some((a, i) =>
    all.some((b, j) => j > i && Math.abs(a.x - b.x) < 90 && Math.abs(a.y - b.y) < 52),
  );
}

export interface OfficeOptions {
  locale: Locale;
  calm: boolean;
  theme: { accent: string; base: string };
  onBack: () => void;
  onText: () => void;
}

/**
 * Oficina en 3D de un proyecto. El lienzo es un dibujo: todo lo que cuenta está también en
 * el panel, que se puede leer y usar con el teclado. Three.js se descarga al entrar aquí.
 */
export function officeView(
  project: PublicProject,
  layout: OfficeLayout,
  o: OfficeOptions,
): LiveView {
  const s = STRINGS[o.locale];
  const { preset, slots } = layout;
  const drawn = new Set(preset.agents.map((a) => a.id));

  let office: OfficeView | null = null;
  let closed = false;
  let agent: string | null = null;
  let observer: ResizeObserver | null = null;

  // Etiquetas sobre el dibujo. Repiten el panel, así que se ocultan a los lectores.
  const people = preset.agents.map((a) => {
    const el = h('button', { type: 'button', class: 'tag', tabindex: '-1' }, a.name);
    el.addEventListener('click', () => pickAgent(agent === a.id ? null : a.id));
    return { id: a.id, el };
  });
  const signs = preset.rooms
    .filter((r) => !layout.empty.has(r.id))
    .map((r) => ({ id: r.id, el: h('span', { class: 'sign' }, textIn(r.name, o.locale)) }));
  const labels = h(
    'div',
    { class: 'labels', 'aria-hidden': 'true' },
    ...signs.map((l) => l.el),
    ...people.map((l) => l.el),
  );

  const status = h('p', { class: 'status', role: 'status' }, s.office.loading);
  const scene = h(
    'div',
    { class: 'scene', role: 'group', tabindex: '0', 'aria-label': s.office.scene(project.name) },
    labels,
    status,
  );

  const doing = h('p', { class: 'doing', role: 'status' });
  const whole = h('button', { type: 'button', class: 'whole' }, s.office.whole);
  whole.addEventListener('click', () => pickAgent(null));
  const back = h('button', { type: 'button', class: 'back' }, s.office.back);
  back.addEventListener('click', o.onBack);

  const choices = new Map<string, HTMLButtonElement>();
  const rooms = officeOf(project).map((room) => {
    const slot = [...slots].find(([, r]) => r.id === room.id)?.[0];
    const name = textIn(room.name, o.locale);
    const enter = slot === undefined ? null : h('button', { type: 'button' }, name);
    enter?.addEventListener('click', () => {
      pickAgent(null);
      if (slot !== undefined) office?.focus({ room: slot });
    });
    const staff = room.agents.map((a) => {
      const label = `${a.name}, ${s.roles[a.role]}`;
      if (!drawn.has(a.id)) return h('span', {}, label);
      const b = h('button', { type: 'button', 'aria-pressed': 'false' }, label);
      b.addEventListener('click', () => pickAgent(agent === a.id ? null : a.id));
      choices.set(a.id, b);
      return b;
    });
    return h(
      'li',
      { class: `place room-${room.kind}` },
      h('span', { class: 'place-name' }, enter ?? name),
      ...staff,
    );
  });

  const summaryLang = langOf(project.summary, o.locale);
  const panel = h(
    'div',
    { class: 'panel' },
    back,
    h('h1', {}, project.name),
    h(
      'p',
      { lang: summaryLang === o.locale ? null : summaryLang },
      textIn(project.summary, o.locale),
    ),
    doing,
    h('ul', { class: 'places', role: 'list' }, ...rooms),
    whole,
    h('p', { class: 'ambient' }, s.office.ambient),
    h('p', { class: 'ambient' }, s.office.tip),
  );
  const el = h('main', { class: 'office' }, scene, panel);

  function pickAgent(id: string | null): void {
    agent = id;
    for (const [key, b] of choices) b.setAttribute('aria-pressed', String(key === id));
    for (const l of people) l.el.classList.toggle('on', l.id === id);
    office?.focus(id === null ? undefined : { agent: id });
    describe();
  }

  let said = '';
  function describe(): void {
    const who = office?.agents.find((a) => a.def.id === agent);
    const text = who ? `${who.def.name}: ${s.office.doing[who.state]}` : '';
    if (text === said) return;
    said = text;
    doing.replaceChildren(text);
  }

  const place = (label: HTMLElement, at: ScreenPoint | null, lift: string) => {
    if (at) label.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, ${lift})`;
  };
  function onFrame(): void {
    if (!office) return;
    const points = signs.map((l) => office?.roomPoint(l.id) ?? null);
    signs.forEach((l, i) => place(l.el, points[i] ?? null, '-50%'));
    labels.classList.toggle('crowded', crowded(points));
    for (const l of people) place(l.el, office.agentPoint(l.id), '-100%');
    describe();
  }

  function gestures(view: OfficeView): void {
    const down = new Map<number, { x: number; y: number }>();
    let travel = 0;
    const gap = () => {
      const [a, b] = [...down.values()];
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    };
    scene.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      if (!down.size) travel = 0;
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    scene.addEventListener('pointermove', (e) => {
      const last = down.get(e.pointerId);
      if (!last) return;
      const [dx, dy, before] = [e.clientX - last.x, e.clientY - last.y, gap()];
      travel += Math.hypot(dx, dy);
      down.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (down.size > 1) {
        if (before > 0) view.zoom(gap() / before);
      } else if (travel > DRAG) {
        // Se captura ya arrastrando: si fuera al tocar, las etiquetas perderían su clic.
        if (!scene.hasPointerCapture(e.pointerId)) scene.setPointerCapture(e.pointerId);
        view.drag(dx, dy);
      }
    });
    const end = (e: PointerEvent) => void down.delete(e.pointerId);
    scene.addEventListener('pointerup', end);
    scene.addEventListener('pointercancel', end);
    scene.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        view.zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.002));
      },
      { passive: false },
    );
    scene.addEventListener('keydown', (e) => {
      const turn = {
        ArrowLeft: [40, 0],
        ArrowRight: [-40, 0],
        ArrowUp: [0, 40],
        ArrowDown: [0, -40],
      }[e.key];
      const zoom = { '+': 1.25, '-': 0.8 }[e.key];
      if (!turn && !zoom && e.key !== 'Escape') return;
      e.preventDefault();
      if (turn) view.drag(turn[0] ?? 0, turn[1] ?? 0);
      else if (zoom) view.zoom(zoom);
      else pickAgent(null);
    });
  }

  async function open(): Promise<void> {
    const { openOffice } = await import('@myzum/engine/three');
    const [seed = 1] = crypto.getRandomValues(new Uint32Array(1));
    const view = await openOffice({
      layout,
      assets: ASSETS,
      theme: o.theme,
      seed,
      calm: o.calm,
      onFrame,
    });
    // Puede que mientras se descargaba ya se haya salido.
    if (closed) return view.dispose();
    office = view;
    scene.prepend(view.canvas);
    observer = new ResizeObserver(() => view.resize(scene.clientWidth, scene.clientHeight));
    observer.observe(scene);
    view.resize(scene.clientWidth, scene.clientHeight);
    gestures(view);
    status.remove();
    el.classList.add('ready');
    if (agent !== null) pickAgent(agent);
    view.start();
  }

  function fail(): void {
    if (closed) return;
    // Sin WebGL o sin modelos: el panel ya cuenta lo mismo, y el modo texto también.
    const text = h('button', { type: 'button' }, s.office.asText);
    text.addEventListener('click', o.onText);
    status.replaceChildren(s.office.failed, text);
  }

  return {
    el,
    start: () => void open().catch(fail),
    stop: () => {
      closed = true;
      observer?.disconnect();
      office?.dispose();
      office = null;
    },
  };
}
