import type { CityTime, TowerLook } from '@myzum/shared';
import { Color, Fog, Raycaster, Vector2, Vector3 } from 'three';
import { layoutDistrict } from '../core/district.ts';
import { City, DAYLIGHT, DECK, LIGHTS } from './city.ts';
import { controls } from './controls.ts';
import type { OfficeOptions, OfficeView } from './controls.ts';
import { peopleOf } from '../core/preset.ts';
import { loadKit } from './kit.ts';
import { HOME, OFFICE_LIMITS, Orbit } from './orbit.ts';
import type { Limits, Pose } from './orbit.ts';
import type { HoloPage } from './projector.ts';
import { LiveOffice } from './room.ts';
import { disposeTree, Stage } from './stage.ts';
import type { Insets, ScreenPoint } from './stage.ts';

/** Lo que tarda en levantarse una torre entera si nada la frena, en segundos. */
export const BUILD_SECONDS = 6.5;

export interface CityOptions {
  /** Una torre por proyecto, con el aspecto que haya elegido su dueño. */
  towers: readonly TowerLook[];
  theme: { accent: string; sky: string; time: CityTime };
  /** Lo que enseña el proyector del centro. */
  cv: readonly HoloPage[];
  /** El visitante pide menos movimiento: nada se mueve solo. */
  calm: boolean;
  onFrame: () => void;
}

export interface CityView {
  canvas: HTMLCanvasElement;
  resize: (width: number, height: number, insets?: Partial<Insets>) => void;
  drag: (dx: number, dy: number) => void;
  zoom: (factor: number) => void;
  /** Destaca una torre y arrima la cámara hacia ella; `null` lo deshace. */
  select: (index: number | null) => void;
  /** Gira la cámara hasta tener una torre delante y se queda quieta; `null` la suelta. */
  face: (index: number | null) => void;
  /**
   * Pone una torre en obras: sube sola, poco a poco, hasta la parte `upTo` (de 0 a 1). Con `null` queda
   * terminada.
   */
  construct: (index: number, upTo: number | null) => void;
  /** Enciende el filo de una torre: verde, ámbar o rojo. */
  light: (index: number, state: keyof typeof LIGHTS) => void;
  /** Torre que hay en un punto del lienzo, o -1. */
  pick: (x: number, y: number) => number;
  /** Si en ese punto está el proyector del centro, sin una torre delante. */
  pickProjector: (x: number, y: number) => boolean;
  /** Punto sobre la azotea de una torre. */
  towerPoint: (index: number) => ScreenPoint;
  /** Cambia la ciudad sin perder la vista: solo se vuelve a hacer lo que cambia. */
  update: (next: Pick<CityOptions, 'towers' | 'theme' | 'cv'>) => void;
  /**
   * Abre la torre y entra en su oficina. `dispose` de lo que devuelve sale de ella. Si ya se está
   * dentro de esa misma, cambia la oficina en el sitio, sin repetir la entrada.
   */
  enter: (index: number, o: Omit<OfficeOptions, 'calm'>) => Promise<OfficeView>;
  start: () => void;
  dispose: () => void;
}

/** Monta la ciudad. Falla si no hay WebGL. */
export function openCity(options: CityOptions): CityView {
  let o = options;
  let district = layoutDistrict(o.towers.length);
  const townOf = (): Pose => ({
    azimuth: 0.55,
    elevation: 0.47,
    span: Math.max(96, district.reach * 2.1),
    x: 0,
    y: 21 + (district.rings.length - 1) * 6,
    z: 0,
    fov: 22,
  });
  let town = townOf();
  const limitsOf = (): Limits => ({ low: 0.14, high: 1.3, near: 45, far: town.span * 1.35 });
  const stage = new Stage(new Orbit({}, town, limitsOf()), o.calm);
  const { orbit, scene, renderer } = stage;
  renderer.localClippingEnabled = true;
  const fog = new Fog(o.theme.sky, 100, 400);
  scene.fog = fog;

  /** Levanta la ciudad entera, con su cielo y su luz. */
  function raise(): City {
    const sky = new Color(o.theme.sky);
    fog.color.copy(sky);
    scene.background = sky;
    stage.daylight(DAYLIGHT[o.theme.time]);
    const raised = new City(renderer, district, {
      accent: o.theme.accent,
      looks: o.towers,
      cv: o.cv,
      onChange: () => (stage.dirty = true),
      time: o.theme.time,
    });
    scene.add(raised.group);
    return raised;
  }
  let city = raise();
  const sunlit = () => stage.light(0, 0, 0, Math.min(150, district.reach + 30));
  sunlit();

  const target = new Vector3();
  let time = 0;
  let beat = false;
  let idle = 0;
  /** Torre abierta o abriéndose, y cuánto lo está. */
  let main = -1;
  let opened = 0;
  let goal = 0;
  let office: LiveOffice | null = null;
  let follow: (() => void) | null = null;
  let onOfficeFrame: (() => void) | null = null;
  let selected: number | null = null;
  /** Mientras se mira una torre a propósito, la ciudad no gira sola. */
  let held = false;

  /** Torres en obras: por dónde van y hasta dónde pueden llegar. */
  const works = new Map<number, { now: number; upTo: number }>();
  let clock = performance.now();
  const finish = (index: number) => {
    if (!works.delete(index)) return;
    city.work(index, null, time);
    stage.shade();
    stage.dirty = true;
  };

  const touch = () => (idle = 0);

  stage.onStep = (dt) => {
    if (!o.calm) {
      time += dt;
      idle += dt;
      city.tick(time, dt);
      office?.step(dt);
      // Gira despacio mientras nadie toca nada.
      if (main < 0 && !held && idle > 4) orbit.goal.azimuth += dt * 0.035;
      stage.dirty = true;
    }
    // Con el reloj de verdad: en un equipo lento la obra va a saltos, pero acaba a su hora.
    const at = performance.now();
    const spent = Math.min(1, (at - clock) / 1000);
    clock = at;
    for (const [i, w] of works) {
      const step = o.calm ? 1 : spent / BUILD_SECONDS;
      w.now = Math.min(Math.max(w.now, w.upTo), w.now + step);
      city.work(i, w.now, time);
      stage.shade();
      stage.dirty = true;
    }
    if (opened !== goal) {
      const step = o.calm ? 1 : dt / 1.5;
      opened = goal > opened ? Math.min(goal, opened + step) : Math.max(goal, opened - step);
      city.open(main, opened);
      stage.shade();
      stage.dirty = true;
      if (office) office.model.group.visible = opened > 0.1;
      if (opened === 0) close();
    }
    follow?.();
  };
  stage.onAim = () => {
    const { position } = stage.camera;
    city.aim(position, o.calm);
    const distance = position.distanceTo(target.copy(orbit.now));
    const span = orbit.now.span;
    fog.near = distance + span * 0.35;
    fog.far = distance + span * 1.3 + 40;
    stage.camera.far = distance + span * 3 + 120;
    stage.camera.near = Math.max(0.5, distance - span * 1.6 - 60);
    stage.camera.updateProjectionMatrix();
    const at = city.towers[main]?.parcel;
    if (!office || !at) return;
    office.face(position, at);
    // Los agentes se mueven, pero a su sombra le basta con la mitad de fotogramas.
    if (o.calm || (beat = !beat)) stage.shade();
  };
  stage.onFrame = () => {
    onOfficeFrame?.();
    o.onFrame();
  };

  /** La torre ya está cerrada: fuera la oficina. */
  function close(): void {
    if (office) {
      scene.remove(office.model.group);
      disposeTree(office.model.group);
    }
    office = null;
    main = -1;
    sunlit();
  }

  function leave(): void {
    follow = null;
    onOfficeFrame = null;
    goal = 0;
    orbit.settle(town, limitsOf());
    orbit.goal.elevation = town.elevation;
    if (opened === 0) close();
    touch();
  }

  /** Deja las torres nuevas como estaban las de antes: la elegida y la abierta. */
  function restore(): void {
    city.towers.forEach(
      (t, i) => (t.glow.emissiveIntensity = city.glow * (i === selected ? 1.6 : 1)),
    );
    if (main >= 0) city.open(main, opened);
    for (const [i, w] of works) city.work(i, w.now, time);
    stage.shade();
    stage.dirty = true;
  }

  const ray = new Raycaster();
  return {
    canvas: renderer.domElement,
    resize: (w, h, insets) => stage.resize(w, h, insets),
    drag: (dx, dy) => {
      touch();
      orbit.drag(dx, dy);
    },
    zoom: (factor) => {
      touch();
      orbit.zoom(factor);
    },
    update: (next) => {
      const { towers, theme, cv } = o;
      const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
      o = { ...o, ...next };
      if (towers.length === o.towers.length && same(theme, o.theme) && same(cv, o.cv)) {
        city.restyle(o.towers);
        return restore();
      }
      scene.remove(city.group);
      disposeTree(city.group);
      city.dispose();
      const { reach } = district;
      district = layoutDistrict(o.towers.length);
      // Si se ha quitado la torre en la que se estaba, se vuelve a la calle.
      if (main >= o.towers.length) {
        opened = 0;
        leave();
      }
      if (selected !== null && selected >= o.towers.length) selected = null;
      for (const i of [...works.keys()]) if (i >= o.towers.length) works.delete(i);
      city = raise();
      if (reach !== district.reach) {
        town = townOf();
        if (main < 0) orbit.settle(town, limitsOf());
      }
      if (main < 0) sunlit();
      restore();
    },
    select: (index) => {
      selected = index;
      restore();
      if (main >= 0) return;
      const t = index === null ? undefined : city.towers[index];
      orbit.goal.x = (t?.parcel.x ?? 0) * 0.3;
      orbit.goal.z = (t?.parcel.z ?? 0) * 0.3;
    },
    face: (index) => {
      const t = index === null ? undefined : city.towers[index];
      held = t !== undefined;
      touch();
      if (!t || main >= 0) return;
      const { goal: to } = orbit;
      // Un poco de lado, para que se vea el volumen, y por el camino corto.
      const away = t.parcel.turn + 0.3 - to.azimuth;
      to.azimuth += Math.atan2(Math.sin(away), Math.cos(away));
      to.elevation = 0.36;
      to.span = Math.min(town.span * 0.8, 120);
      [to.x, to.z] = [t.parcel.x * 0.75, t.parcel.z * 0.75];
      stage.dirty = true;
    },
    construct: (index, upTo) => {
      if (upTo === null || !city.towers[index]) return finish(index);
      works.set(index, { now: works.get(index)?.now ?? 0, upTo });
      restore();
    },
    light: (index, state) => {
      city.towers[index]?.strip.color.set(LIGHTS[state]);
      stage.dirty = true;
    },
    pick: (x, y) => {
      const { clientWidth: w, clientHeight: h } = renderer.domElement;
      ray.setFromCamera(new Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), stage.camera);
      return city.hit(ray.ray.origin, ray.ray.direction);
    },
    pickProjector: (x, y) => {
      if (main >= 0) return false;
      const { clientWidth: w, clientHeight: h } = renderer.domElement;
      ray.setFromCamera(new Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), stage.camera);
      return city.hitProjector(ray.ray.origin, ray.ray.direction);
    },
    towerPoint: (index) => {
      const t = city.towers[index];
      const w = works.get(index);
      const top = t && w ? t.height * w.now + 5 : (t?.tip ?? 0) + 1;
      return t ? stage.toScreen(t.parcel.x, top, t.parcel.z) : { x: 0, y: 0 };
    },
    enter: async (index, options) => {
      const tower = city.towers[index];
      if (!tower) throw new Error('esa torre no existe');
      // Dentro no hay obras: se entra con todo terminado.
      for (const i of [...works.keys()]) finish(i);
      const { preset } = options.layout;
      const kit = await loadKit(options.assets, peopleOf(preset));
      const again = main === index && goal === 1;
      if (again && office) {
        scene.remove(office.model.group);
        disposeTree(office.model.group);
      } else if (main >= 0) {
        // Si aún se estaba cerrando otra, se cierra del todo antes de abrir esta.
        city.open(main, 0);
        opened = 0;
        close();
      }
      const { x, z, turn } = tower.parcel;
      const live = new LiveOffice(options.layout, kit, options.theme, options.seed);
      live.model.group.position.set(x, DECK, z);
      live.model.group.rotation.y = turn;
      live.model.group.visible = again && opened > 0.1;
      scene.add(live.model.group);
      office = live;
      main = index;
      goal = 1;
      stage.light(x, DECK, z, 11);
      if (!again) orbit.settle({ ...HOME, x, y: DECK + 0.2, z }, OFFICE_LIMITS);
      const { follow: chase, ...view } = controls(stage, live, { x, y: DECK, z, turn }, o.calm);
      follow = chase;
      onOfficeFrame = options.onFrame;
      // Hasta que la torre se abre no hay nada que señalar.
      const shown = <T>(point: T) => (opened > 0.72 ? point : null);
      return {
        ...view,
        roomPoint: (id) => shown(view.roomPoint(id)),
        agentPoint: (id) => shown(view.agentPoint(id)),
        start: () => undefined,
        dispose: leave,
      };
    },
    start: () => stage.start(),
    dispose: () => {
      city.dispose();
      stage.dispose();
    },
  };
}
