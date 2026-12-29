import type {
  OfficeOptions as SceneOptions,
  OfficeView,
  RoomState,
  ScreenPoint,
} from '@myzum/engine/three';
import type { CrewMember, Locale, PublicProject } from '@myzum/shared';
import { peopleOf, placeOf } from '@myzum/engine';
import type { OfficeLayout, OfficeSignal } from '@myzum/engine';
import { detailOf } from './activity.ts';
import type { Activity } from './activity.ts';
import type { LiveView } from './cards-view.ts';
import { h } from './dom.ts';
import { linkList, paintHealth, stackList } from './extras.ts';
import { changesOf, partsOfStep } from './flow.ts';
import type { Step } from './flow.ts';
import { moveScene } from './gestures.ts';
import { langOf, STRINGS, textIn } from './i18n.ts';
import { officeOf } from './office.ts';

/** Modelos del preset, los que genera `pnpm assets:build`. */
export const ASSETS = '/assets/kenney/web-app/';

/** Lo real puede ser de hace días; en modo seguro, además, la hora viene redondeada. */
const REAL = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' } as const;
const MADE_UP = { hour: '2-digit', minute: '2-digit', second: '2-digit' } as const;

/** Si dos salas quedan tan juntas que sus carteles se pisarían: en un móvil, de lejos. */
export function crowded(points: readonly (ScreenPoint | null)[]): boolean {
  const all = points.filter((p) => p !== null);
  return all.some((a, i) =>
    all.some((b, j) => j > i && Math.abs(a.x - b.x) < 90 && Math.abs(a.y - b.y) < 52),
  );
}

/** "Escribiendo código", o qué le pasa. */
const saying = (m: CrewMember, s: (typeof STRINGS)[Locale]): string =>
  m.state === 'working' ? s.crew.doing[m.doing] : s.crew.states[m.state];

export interface OfficeOptions {
  locale: Locale;
  calm: boolean;
  activity: Activity;
  theme: { accent: string; base: string };
  /** A dónde lleva el botón de volver. */
  from: 'city' | 'cards';
  /** Abre la escena: una oficina suelta o la planta de una torre de la ciudad. */
  open: (options: SceneOptions) => Promise<OfficeView>;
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
  const { preset } = layout;
  const drawn = new Set(preset.agents.map((a) => a.id));

  let office: OfficeView | null = null;
  let closed = false;
  let agent: string | null = null;
  let observer: ResizeObserver | null = null;
  const gestures = new AbortController();

  const bubble = h('span', { class: 'bubble' });
  let speaker: string | null = null;
  let quiet: ReturnType<typeof setTimeout> | undefined;

  // Etiquetas sobre el dibujo. Repiten el panel, así que se ocultan a los lectores.
  const people = peopleOf(preset).map((a) => {
    const el = h('button', { type: 'button', class: 'tag', tabindex: '-1' }, a.name);
    el.addEventListener('click', () => pickAgent(agent === a.id ? null : a.id));
    return { id: a.id, name: a.name, el };
  });
  const signs = preset.rooms.map((r) => {
    const name = textIn(r.name, o.locale);
    return { id: r.id, name, el: h('span', { class: 'sign' }, name) };
  });
  const labels = h(
    'div',
    { class: 'labels', 'aria-hidden': 'true' },
    ...signs.map((l) => l.el),
    ...people.map((l) => l.el),
    bubble,
  );

  const status = h('p', { class: 'status', role: 'status' }, s.office.loading);
  const scene = h(
    'div',
    { class: 'scene', role: 'group', tabindex: '0', 'aria-label': s.office.scene(project.name) },
    labels,
    status,
  );

  /** Los agentes de IA de verdad (ADR 0045): lo mismo que se ve en el dibujo, escrito. */
  const crewList = h('ul', { class: 'crew-now', role: 'list' });
  const crewBox = h('section', { class: 'crew-box' }, h('h2', {}, s.crew.title), crewList);
  crewBox.hidden = true;
  /** Por dónde va cada cambio (ADR 0048), también escrito. */
  const flowList = h('ol', { class: 'flow', role: 'list' });
  const flowBox = h('section', { class: 'flow-box' }, h('h2', {}, s.flow.title), flowList);
  flowBox.hidden = true;
  const doing = h('p', { class: 'doing', role: 'status' });
  const whole = h('button', { type: 'button', class: 'whole' }, s.office.whole);
  whole.addEventListener('click', () => pickAgent(null));
  const back = h('button', { type: 'button', class: 'back' }, s.office.back[o.from]);
  back.addEventListener('click', o.onBack);

  const choices = new Map<string, HTMLButtonElement>();
  const rooms = officeOf(project).map((room) => {
    const name = textIn(room.name, o.locale);
    const enter = h('button', { type: 'button' }, name);
    enter.addEventListener('click', () => {
      pickAgent(null);
      office?.focus({ room: room.id });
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
      h('span', { class: 'place-name' }, enter),
      ...staff,
    );
  });

  // Lo que ha pasado, diciendo siempre si es real. Provocar cosas, solo en la simulación.
  const actions = (['ship', 'broken', 'alert', 'release'] as const).map((scenario) => {
    const b = h('button', { type: 'button' }, s.sim.actions[scenario]);
    b.addEventListener('click', () => o.activity.play(project.id, scenario));
    return b;
  });
  const feed = h('ol', { class: 'feed', role: 'log', 'aria-label': s.sim.title });
  const health = h('p', { class: 'state' });
  const badge = h('span', { class: 'badge' });
  const sim = h(
    'section',
    { class: 'sim', 'aria-label': s.sim.title },
    h(
      'div',
      { class: 'provoke' },
      h('h2', {}, s.sim.provoke),
      h('div', { class: 'actions' }, ...actions),
    ),
    h('h2', {}, s.sim.title, badge),
    feed,
  );
  const ambient = h('p', { class: 'ambient' }, s.office.ambient);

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
    health,
    stackList(project.stack, o.locale),
    linkList(project.links, project.name, o.locale),
    crewBox,
    flowBox,
    sim,
    doing,
    h('ul', { class: 'places', role: 'list' }, ...rooms),
    whole,
    ambient,
    h('p', { class: 'ambient hint' }, s.office.tip),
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

  /** Pinta la actividad de este proyecto, o la quita si no hay simulación. */
  function refresh(): void {
    const [on, live] = [o.activity.on(project.id), o.activity.live(project.id)];
    el.classList.toggle('simulated', on);
    el.classList.toggle('real', live);
    badge.replaceChildren(live ? s.live.badge : s.sim.badge);
    paintHealth(health, project.id, o.activity, o.locale);
    const entries = o.activity.log(project.id).slice(0, live ? 8 : 5);
    feed.replaceChildren(
      ...(entries.length
        ? entries.map((e) => {
            const time = new Date(e.at).toLocaleString(o.locale, live ? REAL : MADE_UP);
            const key = `${e.category}.${e.outcome}`;
            return h(
              'li',
              { class: `is-${e.outcome}` },
              `${time}  ${s.sim.log[key] ?? key}`,
              detailOf(e) ? h('small', {}, detailOf(e)) : null,
            );
          })
        : [h('li', {}, live ? s.live.empty : s.sim.empty)]),
    );
    if (!on) {
      office?.calm(false);
      hush();
    }
    paintFlow();
    paintCrew();
  }

  const roomOf = (step: Step) => placeOf(step, preset.rooms);

  /** Un paso, con sus trabajos debajo si se saben. */
  function stepRow(step: Step): HTMLElement {
    const room = signs.find((r) => r.id === roomOf(step))?.name ?? '';
    const state = s.flow.outcomes[step.outcome];
    return h(
      'li',
      { class: `is-${step.outcome}` },
      h('span', {}, step.name ?? s.flow.steps[step.stage ?? step.category]),
      // Con trabajos, la sala la dice cada uno.
      h('small', {}, step.jobs ? state : `${room} · ${state}`),
      step.jobs
        ? h('ol', { class: 'steps', role: 'list' }, ...step.jobs.map((job) => stepRow(job)))
        : null,
    );
  }

  /** Los últimos cambios paso a paso, y cada paso en la sala donde pasa. */
  function paintFlow(): void {
    const changes = o.activity.on(project.id)
      ? changesOf(o.activity.log(project.id), !o.activity.live(project.id))
      : [];
    flowBox.hidden = !changes.length;
    flowList.replaceChildren(
      ...changes.map((c) => {
        const about = [c.ref, c.actor && `@${c.actor}`].filter(Boolean).join(' · ');
        return h(
          'li',
          {},
          h('strong', {}, c.title ?? s.flow.change),
          about ? h('small', {}, about) : null,
          h('ol', { class: 'steps', role: 'list' }, ...c.steps.map((step) => stepRow(step))),
        );
      }),
    );
    // En el dibujo, el último cambio; de los anteriores, solo lo que siga en marcha.
    const rooms = new Map<string, RoomState>();
    const weight = { ok: 0, running: 1, fail: 2 } as const;
    const inside = new Map<string, string[]>();
    changes.forEach((c, i) => {
      for (const step of c.steps.flatMap(partsOfStep)) {
        const room = roomOf(step);
        if (room === null || (i > 0 && step.outcome !== 'running')) continue;
        const was = rooms.get(room);
        if (!was || weight[step.outcome] > weight[was]) rooms.set(room, step.outcome);
        if (step.outcome === 'ok') continue;
        const name = step.name ?? s.flow.steps[step.stage ?? step.category];
        inside.set(room, [...(inside.get(room) ?? []), name]);
      }
    });
    for (const sign of signs) {
      const now = [...new Set(inside.get(sign.id) ?? [])];
      const state = rooms.get(sign.id);
      sign.el.setAttribute('class', state ? `sign is-${state}` : 'sign');
      sign.el.replaceChildren(
        sign.name,
        ...(now.length ? [h('small', {}, now.slice(0, 2).join(' · '))] : []),
      );
    }
    office?.flow(rooms);
  }

  /** Qué hace cada agente de IA, en su etiqueta y en el panel. */
  function paintCrew(): void {
    const crew = o.activity.crew(project.id);
    const now = new Map(crew.map((m) => [m.agent, m]));
    for (const p of people) {
      const m = now.get(p.id);
      const busy = m !== undefined && m.state !== 'done';
      p.el.classList.toggle('hired', busy);
      p.el.classList.toggle('stuck', m?.state === 'trouble' || m?.state === 'waiting');
      p.el.replaceChildren(p.name, ...(busy ? [h('small', {}, saying(m, s))] : []));
      office?.hire(p.id, busy, m?.state !== 'trouble');
    }
    crewBox.hidden = !crew.length;
    crewList.replaceChildren(
      ...crew.map((m) =>
        h(
          'li',
          { class: `is-${m.state}` },
          h('strong', {}, people.find((p) => p.id === m.agent)?.name ?? ''),
          h('span', {}, m.state === 'done' ? s.crew.states.done : saying(m, s)),
          m.title ? h('small', {}, m.title) : null,
        ),
      ),
    );
  }

  function hush(): void {
    speaker = null;
    bubble.replaceChildren();
    bubble.style.visibility = 'hidden';
  }

  function onSignal(projectId: string, signal: OfficeSignal | null): void {
    if (projectId !== project.id) return;
    refresh();
    if (!signal) {
      office?.calm(true);
      paintFlow();
      // Lo que decía el bocadillo puede ser de otra forma de mirar.
      hush();
      return paintCrew();
    }
    const lead = office?.signal(signal) ?? null;
    const words = s.sim.say[`${signal.category}.${signal.outcome}`];
    if (lead === null || !words) return;
    speaker = lead;
    bubble.replaceChildren(words);
    clearTimeout(quiet);
    quiet = setTimeout(hush, 4500);
  }
  let unlisten: () => void = () => undefined;
  let unmeet: () => void = () => undefined;
  let check: ReturnType<typeof setInterval> | undefined;

  const place = (label: HTMLElement, at: ScreenPoint | null, lift: string) => {
    label.style.visibility = at ? 'visible' : 'hidden';
    if (at) label.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, ${lift})`;
  };
  function onFrame(): void {
    if (!office) return;
    const points = signs.map((l) => office?.roomPoint(l.id) ?? null);
    signs.forEach((l, i) => place(l.el, points[i] ?? null, '-50%'));
    labels.classList.toggle('crowded', crowded(points));
    for (const l of people) place(l.el, office.agentPoint(l.id), '-100%');
    if (speaker !== null) place(bubble, office.agentPoint(speaker), 'calc(-100% - 2.1rem)');
    describe();
  }

  async function open(): Promise<void> {
    const [seed = 1] = crypto.getRandomValues(new Uint32Array(1));
    const view = await o.open({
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
    // El dibujo ocupa toda la pantalla y se centra en lo que dejan libre los paneles.
    const fit = () => {
      const [all, side] = [scene.getBoundingClientRect(), panel.getBoundingClientRect()];
      const below = side.width > all.width * 0.7;
      view.resize(all.width, all.height, {
        top: scene.offsetTop + (below ? 178 : 64),
        right: below ? 0 : all.right - side.left,
        bottom: below ? all.bottom - side.top : 0,
      });
    };
    observer = new ResizeObserver(fit);
    observer.observe(scene);
    fit();
    const onKey = (key: string) => {
      if (key !== 'Escape') return false;
      pickAgent(null);
      return true;
    };
    moveScene(scene, { drag: view.drag, zoom: view.zoom, key: onKey }, gestures.signal);
    status.remove();
    el.classList.add('ready');
    if (agent !== null) pickAgent(agent);
    view.start();
    paintFlow();
    paintCrew();
    // Se entra con el proyecto como esté: en marcha o con algo roto.
    const [last] = o.activity.log(project.id);
    if (o.activity.on(project.id) && last) {
      onSignal(project.id, {
        projectId: project.id,
        category: last.category,
        outcome: last.outcome,
        stage: last.stage,
      });
    }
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
    refresh,
    start: () => {
      refresh();
      unlisten = o.activity.listen(onSignal);
      unmeet = o.activity.listenCrew((m) => m.projectId === project.id && paintCrew());
      // Quien lleva mucho callado deja la mesa aunque nadie lo diga.
      check = setInterval(paintCrew, 30_000);
      open().catch(fail);
    },
    stop: () => {
      closed = true;
      unlisten();
      unmeet();
      clearInterval(check);
      clearTimeout(quiet);
      gestures.abort();
      observer?.disconnect();
      office?.dispose();
      office = null;
    },
  };
}
