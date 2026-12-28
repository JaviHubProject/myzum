import type { CityView, OfficeView, ScreenPoint, PieceShots } from '@myzum/engine/three';
import type { AgentLook, Locale, PublicPage, TowerShape, FurnitureKind } from '@myzum/shared';
import { holoPages } from '../cv.ts';
import { h } from '../dom.ts';
import { moveScene } from '../gestures.ts';
import { planOf } from '../plan.ts';
import { ASSETS } from '../office-view.ts';
import { palette } from '../theme.ts';
import { officeKey } from './draft.ts';

/** Lo que hay que enseñar: la ciudad y, si se tocan los personajes, la oficina por dentro. */
export interface Shot {
  page: PublicPage;
  locale: Locale;
  /** Proyecto que se está editando, o -1. */
  project: number;
  inside: boolean;
  agent: string | null;
  /** Sala que se está amueblando. */
  room: string | null;
  /** Edificios en obras, por id de proyecto, y hasta dónde pueden subir. */
  works: ReadonlyMap<string, number>;
  /** Cómo se llama uno en obras. */
  label: (name: string) => string;
}

export interface SceneOptions {
  label: string;
  calm: boolean;
  onTower: (index: number) => void;
  onAgent: (id: string) => void;
  onProjector: () => void;
  onFail: () => void;
}

/**
 * La ciudad de verdad detrás del panel. Es siempre la misma escena: al editar solo se rehace lo que
 * cambia, y los cambios se aplican de uno en uno aunque se escriba deprisa.
 */
export class EditScene {
  readonly el: HTMLElement;
  readonly #labels = h('div', { class: 'labels', 'aria-hidden': 'true' });
  readonly #o: SceneOptions;
  readonly #off = new AbortController();
  #city: CityView | null = null;
  #office: { id: string; key: string; view: OfficeView } | null = null;
  #tags: { el: HTMLButtonElement; at: () => ScreenPoint | null }[] = [];
  #shot: Shot | null = null;
  #busy = false;
  #late = false;
  #fresh = false;
  /** Torre que se tiene delante. Solo se gira al cambiar de torre, no a cada cambio. */
  #faced: string | null = null;
  #insets = { right: 0, bottom: 0, top: 64 };

  constructor(o: SceneOptions) {
    this.#o = o;
    this.el = h(
      'div',
      { class: 'scene', role: 'group', tabindex: '0', 'aria-label': o.label },
      this.#labels,
    );
    new ResizeObserver(() => this.#fit()).observe(this.el);
  }

  /** Lo que tapa el panel. */
  frame(insets: { right: number; bottom: number; top: number }): void {
    this.#insets = insets;
    this.#fit();
  }

  #fit(): void {
    this.#city?.resize(this.el.clientWidth, this.el.clientHeight, this.#insets);
  }

  /** Vuelve a pedir el PDF: ha cambiado, pero su dirección es la misma. */
  refreshCv(): void {
    this.#fresh = true;
  }

  show(shot: Shot): void {
    this.#shot = shot;
    if (this.#busy) this.#late = true;
    else void this.#work();
  }

  async #work(): Promise<void> {
    this.#busy = true;
    try {
      do {
        this.#late = false;
        await this.#draw();
      } while (this.#late && !this.#off.signal.aborted);
    } catch {
      this.#o.onFail();
    } finally {
      this.#busy = false;
    }
  }

  async #draw(): Promise<void> {
    const shot = this.#shot;
    if (!shot) return;
    const { page, locale, calm } = { ...shot, calm: this.#o.calm };
    const { accent, night, tint } = palette(page.page.theme);
    const look = {
      towers: page.projects.map((p) => p.tower ?? {}),
      theme: { accent, sky: night, time: page.page.theme.time ?? ('night' as const) },
      cv: holoPages(page.page, locale),
    };
    if (!this.#city) {
      const { openCity } = await import('@myzum/engine/three');
      if (this.#off.signal.aborted) return;
      this.#city = openCity({ ...look, calm, onFrame: () => this.#place() });
      this.el.prepend(this.#city.canvas);
      this.#fit();
      this.#listen(this.#city);
      this.#city.start();
    } else {
      if (this.#fresh) this.#city.update({ ...look, cv: [] });
      this.#fresh = false;
      this.#city.update(look);
    }
    const city = this.#city;
    page.projects.forEach((p, i) => city.construct(i, shot.works.get(p.id) ?? null));
    const project = page.projects[shot.project];
    const plan = shot.inside && project ? planOf(project) : null;

    if (this.#office && (!plan || this.#office.id !== project?.id)) {
      this.#office.view.dispose();
      this.#office = null;
    }
    if (plan && project) {
      const key = officeKey(project);
      if (this.#office?.key !== key) {
        const view = await city.enter(shot.project, {
          layout: plan,
          assets: ASSETS,
          theme: { accent, base: tint },
          seed: 7,
          onFrame: () => this.#place(),
        });
        if (this.#off.signal.aborted) return;
        this.#office = { id: project.id, key, view };
      }
      const { agent, room } = shot;
      this.#office?.view.focus(agent ? { agent } : room ? { room } : undefined);
      this.#faced = null;
    } else {
      const at = project ? shot.project : null;
      city.select(at);
      if (this.#faced !== (project?.id ?? null)) city.face(at);
      this.#faced = project?.id ?? null;
    }
    this.#tag(shot);
  }

  #tag(shot: Shot): void {
    const office = this.#office?.view;
    const tag = (name: string, on: boolean, onClick: () => void) => {
      const el = h(
        'button',
        { type: 'button', class: on ? 'tag on' : 'tag', tabindex: '-1' },
        name,
      );
      el.addEventListener('click', onClick);
      return el;
    };
    this.#tags = office
      ? (shot.page.projects[shot.project]?.agents ?? []).map((a) => ({
          el: tag(a.name, a.id === shot.agent, () => this.#o.onAgent(a.id)),
          at: () => office.agentPoint(a.id),
        }))
      : shot.page.projects.map((p, i) => ({
          el: tag(shot.works.has(p.id) ? shot.label(p.name) : p.name, i === shot.project, () =>
            this.#o.onTower(i),
          ),
          at: () => this.#city?.towerPoint(i) ?? null,
        }));
    this.#labels.replaceChildren(...this.#tags.map((t) => t.el));
    this.#place();
  }

  #place(): void {
    for (const { el, at } of this.#tags) {
      const p = at();
      const seen = p !== null && p.y > 0;
      el.style.visibility = seen ? 'visible' : 'hidden';
      // Con una torre muy alta, el nombre no se mete debajo de la barra.
      const y = p && Math.max(p.y, this.#insets.top + el.offsetHeight);
      if (seen) el.style.transform = `translate(${p.x}px, ${y}px) translate(-50%, -100%)`;
    }
  }

  #listen(city: CityView): void {
    const toProjector = (x: number, y: number) => !this.#office && city.pickProjector(x, y);
    const tower = (x: number, y: number) => (this.#office ? -1 : city.pick(x, y));
    const moves = {
      drag: city.drag,
      zoom: city.zoom,
      hover: (x: number, y: number) =>
        this.el.classList.toggle('over', tower(x, y) >= 0 || toProjector(x, y)),
      tap: (x: number, y: number) => {
        const i = tower(x, y);
        if (i >= 0) this.#o.onTower(i);
        else if (toProjector(x, y)) this.#o.onProjector();
      },
    };
    moveScene(this.el, moves, this.#off.signal);
  }

  stop(): void {
    this.#off.abort();
    this.#city?.dispose();
    this.#city = null;
  }
}

type Shots = {
  towers: Map<TowerShape, HTMLCanvasElement>;
  people: Map<AgentLook, HTMLCanvasElement>;
};

/** Lado de la foto de un mueble. */
const PIECE = 168;

/** Las fotos de las torres, los personajes y los muebles para elegir. Se hacen una vez, al necesitarlas. */
export class Album {
  readonly #accent: string;
  #towers: Promise<Shots['towers']> | null = null;
  #people: Promise<Shots['people']> | null = null;
  #studio: Promise<PieceShots> | null = null;
  readonly #pieces = new Map<FurnitureKind, HTMLCanvasElement>();
  #queue: Promise<unknown> = Promise.resolve();
  #closed = false;

  constructor(accent: string) {
    this.#accent = accent;
  }

  /** Un hueco con el tamaño de la foto, que se rellena cuando está hecha. */
  #slot<K extends string>(
    shots: Promise<Map<K, HTMLCanvasElement>>,
    key: K,
    w: number,
    height: number,
  ): HTMLCanvasElement {
    const canvas = h('canvas', { 'aria-hidden': 'true' });
    [canvas.width, canvas.height] = [w, height];
    void shots.then(
      (all) => {
        const shot = all.get(key);
        if (shot) canvas.getContext('2d')?.drawImage(shot, 0, 0, w, height);
      },
      // Sin 3D no hay foto, y el nombre está escrito debajo.
      () => undefined,
    );
    return canvas;
  }

  tower(shape: TowerShape): HTMLCanvasElement {
    this.#towers ??= import('@myzum/engine/three').then((e) => e.towerShots(this.#accent));
    return this.#slot(this.#towers, shape, 132, 200);
  }

  /** Un mueble. Se van haciendo de una en una, entre fotograma y fotograma, y se guardan. */
  piece(kind: FurnitureKind): HTMLCanvasElement {
    const canvas = h('canvas', { 'aria-hidden': 'true' });
    [canvas.width, canvas.height] = [PIECE, PIECE];
    this.#queue = this.#queue.then(() => this.#draw(kind, canvas)).catch(() => undefined);
    return canvas;
  }

  /** Sin 3D no hay dibujo, y el nombre está escrito debajo. */
  async #draw(kind: FurnitureKind, canvas: HTMLCanvasElement): Promise<void> {
    let shot = this.#pieces.get(kind);
    if (!shot) {
      // Si ya se está mirando otra categoría, esta no corre prisa.
      if (!canvas.isConnected || this.#closed) return;
      this.#studio ??= import('@myzum/engine/three').then((e) => e.pieceShots(ASSETS));
      const studio = await this.#studio;
      if (this.#closed) return;
      shot = studio.shoot(kind);
      this.#pieces.set(kind, shot);
      await new Promise((next) => setTimeout(next));
    }
    canvas.getContext('2d')?.drawImage(shot, 0, 0, PIECE, PIECE);
  }

  stop(): void {
    this.#closed = true;
    void this.#studio?.then(
      (s) => s.dispose(),
      () => undefined,
    );
  }

  person(look: AgentLook): HTMLCanvasElement {
    this.#people ??= import('@myzum/engine/three').then((e) => e.portraits(ASSETS));
    return this.#slot(this.#people, look, 160, 160);
  }
}
