import {
  BackSide,
  BoxGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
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
import type { District, Parcel } from '../core/district.ts';
import { createRng } from '../core/rng.ts';
import type { Rng } from '../core/rng.ts';
import { Builder } from './builder.ts';
import { NEUTRAL, slab } from './office.ts';
import { designOf, facadeTextures, flat, shade, shaft, tree } from './towers.ts';
import type { Facade } from './towers.ts';

/** Cota de la planta en la que está la oficina, y del agua. */
export const DECK = 14;
const WATER = -1.5;
const GREEN = '#4ade80';
/** Color del filo de cada torre según cómo va su proyecto. */
export const LIGHTS = { idle: NEUTRAL, ok: GREEN, running: '#ffc53d', fail: '#ff3650' } as const;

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
  readonly #boats: { mesh: Object3D; z: number; reach: number; speed: number; at: number }[] = [];
  /** Cuánto brillan las ventanas a esta hora. */
  readonly glow: number;
  readonly #light: Daylight;
  readonly #sunny: boolean;
  #people: InstancedMesh | null = null;
  #walkers: { z: number; reach: number; at: number; speed: number }[] = [];

  constructor(renderer: WebGLRenderer, district: District, o: CityOptions) {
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
    this.towers = district.parcels.map((p, i) => this.#tower(p, i, o, rng));
    this.#ground(district, o, rng);
    this.#life(district, rng);
  }

  #tower(parcel: Parcel, index: number, o: CityOptions, rng: Rng): Tower {
    const { design, lap } = designOf(o.looks, index);
    const look = o.looks[index] ?? {};
    const trim = look.trim ?? o.accent;
    const tint = look.color ?? shade(design.tint, lap * 0.09);
    const extra = lap === 0 ? 0 : ((lap * 5 + index * 3) % 7) - 3;
    const sections = design.sections.map((s) => ({
      ...s,
      from: s.from && s.from + extra,
      to: s.to + extra,
    }));
    const [first] = sections;
    const last = sections[sections.length - 1];
    if (!first || !last) throw new Error('torre sin plantas');
    const height = last.to;
    const [map, emissiveMap] = this.#facades[design.facade];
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
    const add = (mesh: Mesh, y = 0, shadow = true) => {
      mesh.position.y = y;
      mesh.castShadow = mesh.receiveShadow = shadow;
      group.add(mesh);
      return mesh;
    };
    add(new Mesh(shaft(sections), glow));
    const wider = (k: number) => first.outline.map(([x, z]): [number, number] => [x * k, z * k]);
    const lobby = shaft([{ outline: wider(1.012), from: 0, to: 2.4 }]);
    add(new Mesh(lobby, new MeshBasicMaterial({ color: '#e8c48f' })), 0, false);
    const canopy = new Builder('#ffffff');
    canopy.geometry(flat(wider(1.08)), '#f3efff', 0, 2.7, 0);
    canopy.geometry(shaft([{ outline: wider(1.08), from: 0, to: 0.3 }]), trim, 0, 2.4, 0);
    add(canopy.mesh(this.#solid));
    const stone = new MeshStandardMaterial({ color: '#d9d3e6', roughness: 0.9 });
    const deck = add(new Mesh(flat(first.outline), stone), DECK - 0.36);
    deck.visible = false;

    const crown = new Group();
    const lidMaterial = new MeshStandardMaterial({ color: '#8a86a8', roughness: 0.9 });
    const lids = sections.map((s) => {
      const mesh = new Mesh(flat(s.outline), lidMaterial);
      mesh.receiveShadow = true;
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
    crown.add(new Mesh(strip, state));
    crown.position.y = height;
    group.add(crown);
    this.group.add(group);

    roof.geometry.computeBoundingBox();
    const half = Math.max(...first.outline.flat().map(Math.abs));
    const tip = height + (roof.geometry.boundingBox?.max.y ?? 0);
    return { parcel, height, tip, half, group, crown, lids, deck, cut, glow, strip: state };
  }

  #ground(district: District, o: CityOptions, rng: Rng): void {
    const stone = new MeshStandardMaterial({ color: this.#light.stone, roughness: 0.95 });
    const edge = new MeshStandardMaterial({ color: '#a49cc4', roughness: 0.9 });
    const b = new Builder(o.accent);
    const place = (mesh: Mesh, x: number, y: number, z: number) => {
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };
    const lamps: [number, number][] = [];
    for (const { x, z, w, d } of district.quays) {
      place(new Mesh(slab(w, d, 2.2, 3), edge), x, -0.14, z);
      place(new Mesh(slab(w - 1.4, d - 1.4, 1.8, 0.6), stone), x, 0, z);
      for (let i = 0; i * 3.4 < w - 5; i++) {
        for (const side of [-1, 1]) {
          const [px, pz] = [x - w / 2 + 2.5 + i * 3.4, z + side * (d / 2 - 1.7)];
          if (i % 2) lamps.push([px, pz]);
          else tree(b, px, pz, rng);
        }
      }
      // Los huecos entre torres, y los extremos, son parques.
      const near = district.parcels.filter((p) => Math.abs(p.z - z) < 1);
      for (let px = x - w / 2 + 6; px < x + w / 2 - 5; px += 6) {
        if (near.some((p) => Math.abs(p.x - px) < 11)) continue;
        b.box(5, 0.08, d - 9, '#4f9268', px, 0.04, z);
        for (let k = 0; k < 5; k++) {
          tree(b, px + (rng.next() - 0.5) * 4, z + (rng.next() - 0.5) * (d - 11), rng);
        }
      }
    }
    // Puentes de un muelle al siguiente.
    district.quays.slice(1).forEach((q, i) => {
      const before = district.quays[i];
      if (!before) return;
      const [mid, length] = [(q.z + before.z) / 2, before.z - q.z - q.d + 4];
      for (const x of [-0.32, 0.18].map((k) => k * q.w)) {
        b.box(2.6, 0.25, length, '#d9d2ec', x, 0.35, mid);
        for (const s of [-1.25, 1.25]) b.box(0.12, 0.7, length, '#f3efff', x + s, 0.8, mid);
      }
    });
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

  /** Edificios sin nombre alrededor, para que el distrito no flote en mitad del mar. */
  #skyline(district: District, rng: Rng): void {
    const roofs = new Builder('#ffffff');
    const bodies: Record<Facade, Parameters<typeof shaft>[0][number][]> = {
      grid: [],
      bands: [],
      fins: [],
    };
    const { x: hx, z: hz } = district.half;
    const block = (x: number, z: number, height: number) => {
      const [w, d] = [8 + rng.next() * 3, 8 + rng.next() * 3];
      const corners: [number, number][] = [
        [x + w / 2, z - d / 2],
        [x + w / 2, z + d / 2],
        [x - w / 2, z + d / 2],
        [x - w / 2, z - d / 2],
      ];
      bodies[rng.pick(['grid', 'bands', 'fins'] as const)].push({
        outline: corners,
        from: 0,
        to: height,
      });
      roofs.box(w - 0.1, 0.3, d - 0.1, '#6d699a', x, height + 0.1, z);
      roofs.box(w * 0.4, 1, d * 0.4, '#7f7bb0', x, height + 0.6, z);
    };
    const land = new MeshStandardMaterial({ color: this.#light.stone, roughness: 0.95 });
    const shore = (x: number, z: number, w: number, d: number) => {
      const mesh = new Mesh(slab(w, d, 3, 3), land);
      mesh.position.set(x, -0.1, z);
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };
    // Bajos a los lados y altos al fondo: nunca tapan las torres con nombre.
    for (const side of [-1, 1]) {
      const x = side * (hx + 27);
      shore(x, 0, 28, hz * 2 + 14);
      for (let z = -hz; z <= hz; z += 12) {
        for (const k of [-6.5, 6.5]) block(x + k, z, 3 + rng.next() ** 2 * 9);
      }
    }
    for (const side of [-1, 1]) {
      const z = side * (hz + 27);
      shore(0, z, hx * 2 + 12, 26);
      for (let x = -hx; x <= hx; x += 12.5) {
        const tall = side < 0 ? 9 + rng.next() * 14 : 3 + rng.next() * 5;
        for (const k of [-6, 6]) block(x, z + k, tall * (0.8 + rng.next() * 0.4));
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
    const reach = district.half.x + 6;
    const lanes = district.quays.map((q) => q.z - q.d / 2 - 5);
    const [front] = district.quays;
    if (front) lanes.push(front.z + front.d / 2 + 5);
    lanes.forEach((z, i) => {
      const b = new Builder('#ffffff');
      const hull = new CylinderGeometry(1, 0.7, 0.7, 4).rotateY(Math.PI / 4).scale(2.6, 1, 1.1);
      b.geometry(hull, ['#ff8a5c', '#ffffff', '#ffd24a'][i % 3] ?? '#ffffff', 0, 0.2, 0);
      b.geometry(new BoxGeometry(1.7, 0.75, 1.1), '#fbf7ff', -0.4, 0.85, 0);
      const mesh = b.mesh(this.#solid);
      // Se mueve, y las sombras de la ciudad están quietas.
      mesh.castShadow = false;
      this.group.add(mesh);
      this.#boats.push({ mesh, z, reach, speed: 1.6 + rng.next(), at: rng.next() * reach * 4 });
    });
    const count = Math.min(120, district.quays.length * 26);
    const body = new CapsuleGeometry(0.16, 0.42, 3, 8).translate(0, 0.4, 0);
    const people = new InstancedMesh(body, new MeshStandardMaterial({ roughness: 0.8 }), count);
    const colors = ['#ffd24a', '#ff7a59', '#7fd1ff', '#ffffff', '#b79bff', '#8ee6a1'];
    this.#walkers = Array.from({ length: count }, (_, i) => {
      people.setColorAt(i, new Color(rng.pick(colors)));
      const q = rng.pick(district.quays);
      const side = rng.next() < 0.5 ? -1 : 1;
      return {
        z: q.z + side * (q.d / 2 - 2.6 - rng.next() * 0.9),
        reach: q.w / 2 - 3,
        at: rng.next() * q.w * 2,
        speed: 0.5 + rng.next() * 0.6,
      };
    });
    this.#people = people;
    this.group.add(people);
    this.tick(0, 0);
  }

  /** Ida y vuelta entre -reach y reach. */
  static #along(at: number, reach: number): { x: number; forward: boolean } {
    const lap = reach * 4;
    const t = ((at % lap) + lap) % lap;
    return t < reach * 2 ? { x: t - reach, forward: true } : { x: reach * 3 - t, forward: false };
  }

  tick(time: number, dt: number): void {
    this.#waves.offset.set(time * 0.012, time * 0.007);
    for (const b of this.#boats) {
      b.at += b.speed * dt;
      const { x, forward } = City.#along(b.at, b.reach);
      b.mesh.position.set(x, WATER + 0.15 + Math.sin(time * 1.3 + b.z) * 0.06, b.z);
      b.mesh.rotation.y = forward ? 0 : Math.PI;
    }
    const m = new Matrix4();
    this.#walkers.forEach((w, i) => {
      w.at += w.speed * dt;
      const { x } = City.#along(w.at, w.reach);
      const hop = Math.abs(Math.sin(time * 7 + i)) * 0.06;
      this.#people?.setMatrixAt(i, m.makeTranslation(x, 0.05 + hop, w.z));
    });
    if (this.#people) this.#people.instanceMatrix.needsUpdate = true;
  }

  /**
   * Abre la torre `main` planta a planta hasta dejar la oficina al aire. `k` va de 0 (cerrada)
   * a 1. Las demás bajan por debajo de esa planta para no taparla.
   */
  open(main: number, k: number): void {
    const opening = smooth((k - 0.08) / 0.7);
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

  /** Torre que cruza un rayo, o -1. */
  hit(origin: Vector3, direction: Vector3): number {
    let best = -1;
    let nearest = Infinity;
    this.towers.forEach(({ parcel, half, tip }, i) => {
      const low = [parcel.x - half, 0, parcel.z - half] as const;
      const high = [parcel.x + half, tip, parcel.z + half] as const;
      const [from, along] = [origin.toArray(), direction.toArray()];
      let [enter, exit] = [0, Infinity];
      for (let axis = 0; axis < 3; axis++) {
        const [o, d] = [from[axis] ?? 0, along[axis] || 1e-9];
        const a = ((low[axis] ?? 0) - o) / d;
        const b = ((high[axis] ?? 0) - o) / d;
        enter = Math.max(enter, Math.min(a, b));
        exit = Math.min(exit, Math.max(a, b));
      }
      if (enter <= exit && enter < nearest) [best, nearest] = [i, enter];
    });
    return best;
  }

  dispose(): void {
    this.#env.dispose();
    this.#waves.dispose();
    for (const pair of Object.values(this.#facades)) for (const t of pair) t.dispose();
  }
}
