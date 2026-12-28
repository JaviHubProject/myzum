import {
  BackSide,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhongMaterial,
  MeshStandardMaterial,
  Plane,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import type { Object3D, Texture, WebGLRenderer } from 'three';
import type { CityTime, TowerLook } from '@myzum/shared';
import { CANAL } from '../core/district.ts';
import type { District, Parcel } from '../core/district.ts';
import { createRng } from '../core/rng.ts';
import type { Rng } from '../core/rng.ts';
import { Builder } from './builder.ts';
import { NEUTRAL } from './office.ts';
import { plinth, Projector } from './projector.ts';
import { Site } from './site.ts';
import type { HoloPage } from './projector.ts';
import { dress } from './extras.ts';
import { designOf, facadeTextures, flat, growth, shade, shaft, tree } from './towers.ts';
import type { Facade } from './towers.ts';

/** Cota de la planta en la que está la oficina, y del agua. */
export const DECK = 14;
const WATER = -1.5;
const GREEN = '#4ade80';
/** Color del filo de cada torre según cómo va su proyecto. */
export const LIGHTS = { idle: NEUTRAL, ok: GREEN, running: '#ffc53d', fail: '#ff3650' } as const;

/** Fondo de los parques entre torres. */
const LAWN = 13;
const polar = (turn: number, radius: number): [number, number] => [
  Math.sin(turn) * radius,
  Math.cos(turn) * radius,
];

/** Anillo de tierra (o disco, con `inner` 0) de `depth` de grosor y la cara de arriba en y = 0. */
function annulus(inner: number, outer: number, depth: number): BufferGeometry {
  const parts = 96;
  const p: number[] = [];
  const n: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[], normal: number[]) => {
    for (const v of [a, b, c, a, c, d]) {
      p.push(...v);
      n.push(...normal);
    }
  };
  for (let i = 0; i < parts; i++) {
    const [t0, t1] = [(i / parts) * Math.PI * 2, ((i + 1) / parts) * Math.PI * 2];
    const [[ax, az], [bx, bz]] = [polar(t0, 1), polar(t1, 1)];
    const at = (x: number, z: number, r: number, y: number) => [x * r, y, z * r];
    const [mx, mz] = polar((t0 + t1) / 2, 1);
    quad(
      at(ax, az, inner, 0),
      at(ax, az, outer, 0),
      at(bx, bz, outer, 0),
      at(bx, bz, inner, 0),
      [0, 1, 0],
    );
    quad(
      at(ax, az, outer, 0),
      at(ax, az, outer, -depth),
      at(bx, bz, outer, -depth),
      at(bx, bz, outer, 0),
      [mx, 0, mz],
    );
    if (!inner) continue;
    quad(
      at(bx, bz, inner, 0),
      at(bx, bz, inner, -depth),
      at(ax, az, inner, -depth),
      at(ax, az, inner, 0),
      [-mx, 0, -mz],
    );
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new Float32BufferAttribute(n, 3));
  return g;
}

/** Una caja con base cuadrada, girada sobre su eje. */
interface Block {
  x: number;
  z: number;
  turn: number;
  half: number;
  tip: number;
}
/** Distancia a la que un rayo entra en una caja, o null si pasa de largo. */
export function enters(origin: Vector3, direction: Vector3, b: Block): number | null {
  const [cos, sin] = [Math.cos(b.turn), Math.sin(b.turn)];
  const local = (x: number, z: number) => [x * cos - z * sin, z * cos + x * sin] as const;
  const [ox, oz] = local(origin.x - b.x, origin.z - b.z);
  const [dx, dz] = local(direction.x, direction.z);
  let [enter, exit] = [0, Infinity];
  for (const [from, along, low, high] of [
    [ox, dx, -b.half, b.half],
    [origin.y, direction.y, 0, b.tip],
    [oz, dz, -b.half, b.half],
  ] as const) {
    const d = along || 1e-9;
    const [p, q] = [(low - from) / d, (high - from) / d];
    enter = Math.max(enter, Math.min(p, q));
    exit = Math.min(exit, Math.max(p, q));
  }
  return enter <= exit ? enter : null;
}

const smooth = (v: number) => {
  const x = Math.min(1, Math.max(0, v));
  return x * x * (3 - 2 * x);
};

export interface Tower {
  parcel: Parcel;
  height: number;
  /** Lo más alto que llega, contando la azotea. */
  tip: number;
  /** Medio lado de la base, para saber si se ha pulsado. */
  half: number;
  group: Group;
  /** Azotea y tapa: viajan hacia abajo cuando la torre se abre. */
  crown: Group;
  lids: { mesh: Mesh; from: number; to: number }[];
  /** El remate de la azotea: lo último que se pone. */
  hat: Object3D[];
  /** Portal y marquesina. */
  base: Mesh[];
  /** Mientras está en obras. */
  site: Site | null;
  deck: Mesh;
  cut: Plane;
  glow: MeshStandardMaterial;
  /** Filo de la azotea: el estado del proyecto. */
  strip: MeshBasicMaterial;
}

/** Un cielo de atardecer en miniatura, solo para que el cristal tenga algo que reflejar. */
function skyLight(renderer: WebGLRenderer): Texture {
  const dome = new SphereGeometry(10, 24, 16);
  const position = dome.getAttribute('position');
  const [low, high, ground] = ['#ffb48a', '#5a62c8', '#1c1a4a'].map((c) => new Color(c));
  const colors: number[] = [];
  const c = new Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) / 10;
    if (low && high && ground) {
      if (y > 0) c.copy(low).lerp(high, Math.min(1, y * 2.4));
      else c.copy(ground).lerp(low, Math.max(0, 1 + y * 5));
    }
    colors.push(c.r, c.g, c.b);
  }
  dome.setAttribute('color', new Float32BufferAttribute(colors, 3));
  const material = new MeshBasicMaterial({ vertexColors: true, side: BackSide });
  const scene = new Scene().add(new Mesh(dome, material));
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(scene, 0.04);
  generator.dispose();
  dome.dispose();
  material.dispose();
  return texture;
}

/** Ondas del agua, como mapa de normales que se desplaza. */
function ripples(): CanvasTexture {
  const n = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d');
  const T = (Math.PI * 2) / n;
  const wave = (i: number, j: number) =>
    Math.sin(T * (3 * i + 2 * j)) +
    0.7 * Math.sin(T * (-2 * i + 5 * j) + 1) +
    0.5 * Math.sin(T * (7 * i + j) + 2) +
    0.4 * Math.sin(T * (-4 * i - 9 * j) + 4);
  if (ctx) {
    const image = ctx.createImageData(n, n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const k = (j * n + i) * 4;
        image.data[k] = 128 - (wave(i + 1, j) - wave(i - 1, j)) * 114;
        image.data[k + 1] = 128 - (wave(i, j + 1) - wave(i, j - 1)) * 114;
        image.data[k + 2] = 235;
        image.data[k + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  const t = new CanvasTexture(canvas);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export interface CityOptions {
  accent: string;
  /** Aspecto de cada torre, en el orden de las parcelas. */
  looks: readonly TowerLook[];
  time: CityTime;
  cv: readonly HoloPage[];
  /** Ha cambiado algo por su cuenta: hay que volver a dibujar. */
  onChange: () => void;
}

interface Daylight {
  sun: string;
  power: number;
  /** Luz de relleno. */
  fill: number;
  /** Brillo de las ventanas; de día, de la fachada entera. */
  glow: number;
  water: string;
  stone: string;
  /** Edificios sin nombre. */
  skyline: string;
}
/** Luz y colores de cada hora. */
export const DAYLIGHT: Record<CityTime, Daylight> = {
  night: {
    sun: '#fff1dc',
    power: 2.5,
    fill: 1.75,
    glow: 0.95,
    water: '#1d2a72',
    stone: '#6b6590',
    skyline: '#8f8cc4',
  },
  dusk: {
    sun: '#ff9a5c',
    power: 3.4,
    fill: 1.35,
    glow: 0.8,
    water: '#2d2a63',
    stone: '#75638c',
    skyline: '#a486b8',
  },
  day: {
    sun: '#fff6e4',
    power: 3.2,
    fill: 2.5,
    glow: 0.45,
    water: '#2a6c9c',
    stone: '#8d95b0',
    skyline: '#c3cbe8',
  },
};

/** El distrito: muelles, canales y una torre por proyecto. */
export class City {
  readonly group = new Group();
  readonly towers: Tower[];
  readonly #env: Texture;
  readonly #waves = ripples();
  readonly #solid = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.8,
    flatShading: true,
  });
  readonly #facades: Record<Facade, [Texture, Texture]>;
  readonly #boats: { mesh: Object3D; radius: number; speed: number; at: number }[] = [];
  readonly #projector: Projector;
  /** Cuánto brillan las ventanas a esta hora. */
  readonly glow: number;
  readonly #light: Daylight;
  readonly #sunny: boolean;
  #people: InstancedMesh | null = null;
  #walkers: { radius: number; at: number; speed: number }[] = [];
  #options: CityOptions;

  constructor(renderer: WebGLRenderer, district: District, o: CityOptions) {
    this.#options = o;
    // Semilla fija: la ciudad es la misma en cada visita.
    const rng = createRng(11);
    this.#light = DAYLIGHT[o.time];
    this.glow = this.#light.glow;
    this.#sunny = o.time === 'day';
    this.#env = skyLight(renderer);
    this.#facades = {
      grid: facadeTextures('grid', rng),
      bands: facadeTextures('bands', rng),
      fins: facadeTextures('fins', rng),
    };
    // Sin proyectos queda un solar vacío, esperando el primero.
    this.towers = district.parcels
      .slice(0, o.looks.length)
      .map((p, i) => this.#tower(p, i, o, rng));
    this.#ground(district, o, rng);
    this.#projector = new Projector(o.cv, 1 + (district.rings.length - 1) * 0.42, o.onChange);
    this.group.add(this.#projector.group);
    this.#life(district, rng);
  }

  /** Vuelve a levantar solo las torres que cambian de aspecto. Los proyectos son los mismos. */
  restyle(looks: readonly TowerLook[]): void {
    const before = this.#options.looks;
    this.#options = { ...this.#options, looks };
    this.towers.forEach((old, i) => {
      const [was, now] = [designOf(before, i), designOf(looks, i)];
      const [a, b] = [before[i], looks[i]];
      const same = was.design === now.design && was.lap === now.lap;
      if (same && JSON.stringify(a ?? {}) === JSON.stringify(b ?? {})) return;
      // Sus texturas y el material de los adornos son de toda la ciudad: no se tiran.
      this.#clear(old.group);
      this.towers[i] = this.#tower(old.parcel, i, this.#options, createRng(11 + i));
    });
  }

  #tower(parcel: Parcel, index: number, o: CityOptions, rng: Rng): Tower {
    const { design, lap } = designOf(o.looks, index);
    const look = o.looks[index] ?? {};
    const trim = look.trim ?? o.accent;
    const tint = look.color ?? shade(design.tint, lap * 0.09);
    const extra = growth(design, look, lap, index);
    const sections = design.sections.map((s) => ({
      ...s,
      from: s.from && s.from + extra,
      to: s.to + extra,
    }));
    const [first] = sections;
    const last = sections[sections.length - 1];
    if (!first || !last) throw new Error('torre sin plantas');
    const height = last.to;
    const [map, emissiveMap] = this.#facades[look.facade ?? design.facade];
    const cut = new Plane(new Vector3(0, -1, 0), height);
    const glow = new MeshStandardMaterial({
      map,
      // De noche brillan las ventanas; de día, las luces apagadas y la fachada al sol.
      emissiveMap: this.#sunny ? map : emissiveMap,
      emissive: this.#sunny ? tint : '#ffffff',
      emissiveIntensity: this.glow,
      color: tint,
      roughness: 0.24,
      metalness: 0.32,
      envMap: this.#env,
      envMapIntensity: 0.95,
      clippingPlanes: [cut],
      clipShadows: true,
    });

    const group = new Group();
    group.position.set(parcel.x, 0, parcel.z);
    group.rotation.y = parcel.turn;
    const add = (mesh: Mesh, y = 0, shadow = true) => {
      mesh.position.y = y;
      mesh.castShadow = mesh.receiveShadow = shadow;
      group.add(mesh);
      return mesh;
    };
    add(new Mesh(shaft(sections), glow));
    const wider = (k: number) => first.outline.map(([x, z]): [number, number] => [x * k, z * k]);
    const lobby = shaft([{ outline: wider(1.012), from: 0, to: 2.4 }]);
    const portal = add(new Mesh(lobby, new MeshBasicMaterial({ color: '#e8c48f' })), 0, false);
    const canopy = new Builder('#ffffff');
    canopy.geometry(flat(wider(1.08)), '#f3efff', 0, 2.7, 0);
    canopy.geometry(shaft([{ outline: wider(1.08), from: 0, to: 0.3 }]), trim, 0, 2.4, 0);
    const marquee = add(canopy.mesh(this.#solid));
    const stone = new MeshStandardMaterial({ color: '#d9d3e6', roughness: 0.9 });
    const deck = add(new Mesh(flat(first.outline), stone), DECK - 0.36);
    deck.visible = false;

    const crown = new Group();
    const lidMaterial = new MeshStandardMaterial({ color: '#8a86a8', roughness: 0.9 });
    const lids = sections.map((s) => {
      const mesh = new Mesh(flat(s.outline), lidMaterial);
      mesh.receiveShadow = true;
      // Arriba solo se ve la tapa del último tramo; al abrirla, la del tramo que toque.
      mesh.visible = s === last;
      crown.add(mesh);
      return { mesh, from: s.from, to: s.to };
    });
    // Terrazas intermedias: se quedan donde están y las borra el corte.
    const ledge = lidMaterial.clone();
    ledge.clippingPlanes = [cut];
    for (const s of sections.slice(0, -1)) add(new Mesh(flat(s.outline), ledge), s.to);
    const hat = new Builder(trim);
    design.crown(hat, trim, rng);
    const roof = hat.mesh(this.#solid);
    crown.add(roof);
    const rim = last.outline.map(([x, z]): [number, number] => [x * 1.015, z * 1.015]);
    const strip = shaft([{ outline: rim, from: -0.5, to: 0 }]);
    const state = new MeshBasicMaterial({ color: LIGHTS.idle });
    const edge = new Mesh(strip, state);
    crown.add(edge);
    const body = { sections, height, trim, tint, rng, cut, sunny: this.#sunny };
    const extras = dress(look.extras ?? [], body, this.#solid);
    for (const part of [extras.ground, extras.wall, extras.neon]) if (part) add(part);
    if (extras.neon) extras.neon.castShadow = extras.neon.receiveShadow = false;
    crown.add(extras.sky);
    crown.position.y = height;
    group.add(crown);
    this.group.add(group);

    roof.geometry.computeBoundingBox();
    const half = Math.max(...first.outline.flat().map(Math.abs));
    const tip = height + (roof.geometry.boundingBox?.max.y ?? 0);
    return {
      parcel,
      height,
      tip,
      half,
      group,
      crown,
      lids,
      hat: [roof, edge, extras.sky],
      base: [portal, marquee, ...(extras.ground ? [extras.ground] : [])],
      site: null,
      deck,
      cut,
      glow,
      strip: state,
    };
  }

  #ground(district: District, o: CityOptions, rng: Rng): void {
    const stone = new MeshStandardMaterial({ color: this.#light.stone, roughness: 0.95 });
    const edge = new MeshStandardMaterial({ color: '#a49cc4', roughness: 0.9 });
    const b = new Builder(o.accent);
    const gold = new MeshBasicMaterial({ color: o.accent });
    const land = (inner: number, outer: number) => {
      const rim = new Mesh(annulus(inner, outer, 3), edge);
      rim.position.y = -0.14;
      const top = new Mesh(annulus(inner && inner + 0.7, outer - 0.7, 0.6), stone);
      rim.receiveShadow = top.receiveShadow = true;
      this.group.add(rim, top);
      // Un filo de oro en cada orilla: desde lejos, es lo que dibuja los anillos.
      for (const radius of inner ? [inner + 0.35, outer - 0.65] : [outer - 0.65]) {
        const line = new Mesh(annulus(radius, radius + 0.3, 0.02), gold);
        line.position.y = 0.03;
        this.group.add(line);
      }
    };
    const lamps: [number, number][] = [];
    /** Árboles y farolas alternados a lo largo de un paseo circular. */
    const walk = (radius: number) => {
      const spots = Math.round((radius * Math.PI * 2) / 3.6 / 2) * 2;
      for (let i = 0; i < spots; i++) {
        const [x, z] = polar((i / spots) * Math.PI * 2, radius);
        if (i % 2) lamps.push([x, z]);
        else tree(b, x, z, rng);
      }
    };

    land(0, district.plaza);
    plinth(b, o.accent);
    walk(district.plaza - 1.6);
    for (const { inner, outer, mid, towers } of district.rings) {
      land(inner, outer);
      walk(inner + 1.6);
      walk(outer - 1.6);
      // Los huecos entre torres son parques, en gajos que siguen la curva.
      const mine = district.parcels.filter((p) => Math.abs(Math.hypot(p.x, p.z) - mid) < 1);
      const plots = Math.floor((mid * Math.PI * 2) / 8);
      const first = mine[0]?.turn ?? 0;
      for (let i = 0; i < plots; i++) {
        const turn = first + ((i + 0.5) / plots) * Math.PI * 2;
        const [x, z] = polar(turn, mid);
        if (mine.some((p) => Math.hypot(p.x - x, p.z - z) < 11.4)) continue;
        const lawn = new BoxGeometry(5.6, 0.08, LAWN);
        b.geometry(lawn, '#4f9268', x, 0.04, z, turn);
        for (let k = 0; k < 5; k++) {
          const [tx, tz] = polar(turn, mid + (rng.next() - 0.5) * (LAWN - 2));
          tree(b, tx + (rng.next() - 0.5) * 3.4, tz + (rng.next() - 0.5) * 3.4, rng);
        }
      }
      // Cuatro puentes hacia el centro, girados en cada anillo como en un laberinto.
      const shift = towers % 2 ? 0.5 : 0.15;
      for (let i = 0; i < 4; i++) {
        const turn = shift + inner * 0.02 + (i / 4) * Math.PI * 2;
        const radius = inner - CANAL / 2;
        const span = CANAL + 3;
        const piece = (w: number, h: number, side: number, y: number, color: string) => {
          const [x, z] = polar(turn, radius);
          const [dx, dz] = [Math.cos(turn) * side, -Math.sin(turn) * side];
          b.geometry(new BoxGeometry(w, h, span), color, x + dx, y, z + dz, turn);
        };
        piece(3, 0.25, 0, 0.35, '#d9d2ec');
        piece(0.14, 0.7, -1.45, 0.8, '#f3efff');
        piece(0.14, 0.7, 1.45, 0.8, '#f3efff');
      }
    }
    for (const [x, z] of lamps) b.box(0.1, 1.7, 0.1, '#e6e0f6', x, 0.85, z);
    this.group.add(b.mesh(this.#solid));
    const bulb = new MeshBasicMaterial({ color: '#ffe2a8' });
    const bulbs = new InstancedMesh(new SphereGeometry(0.17, 8, 6), bulb, lamps.length || 1);
    const m = new Matrix4();
    lamps.forEach(([x, z], i) => bulbs.setMatrixAt(i, m.makeTranslation(x, 1.8, z)));
    bulbs.count = lamps.length;
    this.group.add(bulbs);

    // Medio lienzo es agua: con un material sencillo se ve casi igual y cuesta mucho menos.
    const water = new MeshPhongMaterial({
      color: this.#light.water,
      specular: '#8f7ab8',
      shininess: 34,
      normalMap: this.#waves,
      normalScale: new Vector2(0.12, 0.12),
    });
    this.#waves.repeat.set(44, 44);
    const sea = new Mesh(new PlaneGeometry(1400, 1400), water);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = WATER;
    this.group.add(sea);

    this.#skyline(district, rng);
  }

  /** Un último anillo de edificios bajos y sin nombre: la ciudad sigue, y no tapa a las torres. */
  #skyline(district: District, rng: Rng): void {
    const roofs = new Builder('#ffffff');
    const bodies: Record<Facade, Parameters<typeof shaft>[0][number][]> = {
      grid: [],
      bands: [],
      fins: [],
    };
    const inner = district.reach + CANAL;
    const shore = new Mesh(
      annulus(inner, inner + 30, 3),
      new MeshStandardMaterial({ color: this.#light.stone, roughness: 0.95 }),
    );
    shore.position.y = -0.1;
    shore.receiveShadow = true;
    this.group.add(shore);
    for (const [k, radius] of [inner + 8, inner + 21].entries()) {
      const blocks = Math.floor((radius * Math.PI * 2) / 13.5);
      for (let i = 0; i < blocks; i++) {
        const turn = ((i + k * 0.5) / blocks) * Math.PI * 2;
        const [x, z] = polar(turn, radius);
        const [w, d] = [8 + rng.next() * 2.6, 8 + rng.next() * 2.6];
        const height = 2.4 + rng.next() ** 2 * (4 + k * 4);
        const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
        const corner = (cx: number, cz: number): [number, number] => [
          x + cx * cos + cz * sin,
          z + cz * cos - cx * sin,
        ];
        bodies[rng.pick(['grid', 'bands', 'fins'] as const)].push({
          outline: [
            corner(w / 2, -d / 2),
            corner(w / 2, d / 2),
            corner(-w / 2, d / 2),
            corner(-w / 2, -d / 2),
          ],
          from: 0,
          to: height,
        });
        const roof = new BoxGeometry(w - 0.1, 0.3, d - 0.1);
        roofs.geometry(roof, '#6d699a', x, height + 0.1, z, turn);
        roofs.geometry(new BoxGeometry(w * 0.4, 1, d * 0.4), '#7f7bb0', x, height + 0.6, z, turn);
      }
    }
    for (const style of ['grid', 'bands', 'fins'] as const) {
      const [map, emissiveMap] = this.#facades[style];
      const material = new MeshStandardMaterial({
        map,
        emissiveMap: this.#sunny ? map : emissiveMap,
        emissive: this.#sunny ? this.#light.skyline : '#ffffff',
        emissiveIntensity: this.glow * 0.53,
        color: this.#light.skyline,
        roughness: 0.35,
        metalness: 0.4,
        envMap: this.#env,
        envMapIntensity: 0.6,
      });
      const mesh = new Mesh(shaft(bodies[style]), material);
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    this.group.add(roofs.mesh(this.#solid));
  }

  #life(district: District, rng: Rng): void {
    // Un barco por canal, dando vueltas; en los de fuera, dos.
    const canals = [...district.rings.map((r) => r.inner), district.reach + CANAL];
    canals.forEach((outer, i) => {
      for (let k = 0; k <= Math.min(1, i); k++) {
        const b = new Builder('#ffffff');
        const hull = new CylinderGeometry(1, 0.7, 0.7, 4).rotateY(Math.PI / 4).scale(2.2, 1, 0.95);
        b.geometry(hull, ['#ff8a5c', '#ffffff', '#ffd24a'][(i + k) % 3] ?? '#ffffff', 0, 0.2, 0);
        b.geometry(new BoxGeometry(1.4, 0.7, 0.95), '#fbf7ff', -0.4, 0.85, 0);
        const mesh = b.mesh(this.#solid);
        // Se mueve, y las sombras de la ciudad están quietas.
        mesh.castShadow = false;
        this.group.add(mesh);
        const speed = (1.6 + rng.next()) * (i % 2 ? -1 : 1);
        this.#boats.push({ mesh, radius: outer - CANAL / 2, speed, at: rng.next() * 6 + k * 3 });
      }
    });
    const count = Math.min(140, district.rings.length * 44);
    const body = new CapsuleGeometry(0.16, 0.42, 3, 8).translate(0, 0.4, 0);
    const people = new InstancedMesh(body, new MeshStandardMaterial({ roughness: 0.8 }), count);
    const colors = ['#ffd24a', '#ff7a59', '#7fd1ff', '#ffffff', '#b79bff', '#8ee6a1'];
    this.#walkers = Array.from({ length: count }, (_, i) => {
      people.setColorAt(i, new Color(rng.pick(colors)));
      const { inner, outer } = rng.pick(district.rings);
      const off = 2.6 + rng.next() * 0.9;
      return {
        radius: rng.next() < 0.5 ? inner + off : outer - off,
        at: rng.next() * Math.PI * 2,
        speed: (0.5 + rng.next() * 0.6) * (rng.next() < 0.5 ? -1 : 1),
      };
    });
    this.#people = people;
    this.group.add(people);
    this.tick(0, 0);
  }

  tick(time: number, dt: number): void {
    this.#waves.offset.set(time * 0.012, time * 0.007);
    this.#projector.tick(time);
    for (const b of this.#boats) {
      b.at += (b.speed * dt) / b.radius;
      const [x, z] = polar(b.at, b.radius);
      b.mesh.position.set(x, WATER + 0.15 + Math.sin(time * 1.3 + b.radius) * 0.06, z);
      b.mesh.rotation.y = b.at + (b.speed > 0 ? 0 : Math.PI);
    }
    const m = new Matrix4();
    this.#walkers.forEach((w, i) => {
      w.at += (w.speed * dt) / w.radius;
      const [x, z] = polar(w.at, w.radius);
      const hop = Math.abs(Math.sin(time * 7 + i)) * 0.06;
      this.#people?.setMatrixAt(i, m.makeTranslation(x, 0.05 + hop, z));
    });
    if (this.#people) this.#people.instanceMatrix.needsUpdate = true;
  }

  /**
   * Abre la torre `main` planta a planta hasta dejar la oficina al aire. `k` va de 0 (cerrada)
   * a 1. Las demás bajan por debajo de esa planta para no taparla.
   */
  open(main: number, k: number): void {
    const opening = smooth((k - 0.08) / 0.7);
    // Dentro de una torre, el haz del centro molestaría.
    this.#projector.show(1 - smooth(k / 0.4));
    this.towers.forEach((t, i) => {
      const mine = i === main;
      const target = mine ? DECK - 0.4 : Math.min(t.height, DECK - 6);
      const y = t.height + (target - t.height) * opening;
      t.cut.constant = y;
      t.crown.position.y = y;
      const size = mine ? 1 - smooth((opening - 0.8) / 0.2) : 1;
      t.crown.visible = size > 0.01;
      t.crown.scale.setScalar(Math.max(size, 0.001));
      for (const l of t.lids) l.mesh.visible = y > l.from + 0.01 && y <= l.to + 0.01;
      t.deck.visible = mine && opening > 0.75;
    });
  }

  /**
   * Una torre en obras: `k` es cuánto lleva levantado, de 0 a 1, entre andamios y con su grúa. Con
   * `null` está terminada.
   */
  work(index: number, k: number | null, time: number): void {
    const t = this.towers[index];
    if (!t || (k === null && !t.site)) return;
    const y = t.height * (k ?? 1);
    t.cut.constant = y;
    t.crown.position.y = y;
    // Mientras sube, arriba solo está el suelo de la planta en la que van; el remate, al final.
    const top = smooth(((k ?? 1) - 0.94) / 0.06);
    for (const l of t.lids) l.mesh.visible = y > l.from + 0.01 && y <= l.to + 0.01;
    for (const part of t.hat) {
      part.visible = top > 0.01;
      part.scale.setScalar(Math.max(top, 0.001));
    }
    for (const part of t.base) part.visible = y > 3;
    if (k === null) {
      if (t.site) this.#clear(t.site.group);
      t.site = null;
      return;
    }
    t.site ??= new Site(t, this.#solid, this.#options.accent);
    t.site.at(y, time, index);
  }

  #clear(group: Group): void {
    group.removeFromParent();
    group.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.geometry.dispose();
      if (node.material instanceof Material && node.material !== this.#solid) {
        node.material.dispose();
      }
    });
  }

  /** Torre que cruza un rayo, o -1. */
  hit(origin: Vector3, direction: Vector3): number {
    return this.#nearest(origin, direction).tower;
  }

  /** La hoja del proyector, según desde dónde se mira. */
  aim(camera: Vector3, calm: boolean): void {
    this.#projector.face(Math.atan2(camera.x, camera.z), calm);
  }

  /** El rayo llega al proyector antes que a ninguna torre. */
  hitProjector(origin: Vector3, direction: Vector3): boolean {
    const { radius, top } = this.#projector.touch;
    const box = { x: 0, z: 0, turn: 0, half: radius, tip: top };
    const at = enters(origin, direction, box);
    return at !== null && at < this.#nearest(origin, direction).at;
  }

  #nearest(origin: Vector3, direction: Vector3): { tower: number; at: number } {
    let best = { tower: -1, at: Infinity };
    this.towers.forEach(({ parcel, half, tip }, tower) => {
      const at = enters(origin, direction, { ...parcel, half, tip });
      if (at !== null && at < best.at) best = { tower, at };
    });
    return best;
  }

  dispose(): void {
    this.#env.dispose();
    this.#waves.dispose();
    for (const pair of Object.values(this.#facades)) for (const t of pair) t.dispose();
  }
}
