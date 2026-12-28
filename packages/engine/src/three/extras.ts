import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import type { Material, Plane } from 'three';
import type { TowerExtra } from '@myzum/shared';
import type { Rng } from '../core/rng.ts';
import { Builder } from './builder.ts';
import type { Section } from './towers.ts';
import { tree } from './towers.ts';

/** Con qué se viste una torre. */
export interface Body {
  sections: readonly Section[];
  height: number;
  trim: string;
  tint: string;
  rng: Rng;
  /** Por donde se corta al abrirla o al levantarla. */
  cut: Plane;
  /** De día, los focos del cielo no se ven. */
  sunny: boolean;
}
export interface Dressing {
  /** Lo que está a pie de calle. */
  ground: Builder;
  /** Lo que cuelga de la fachada: se corta con ella. */
  wall: Builder;
  /** Lo mismo, encendido. */
  neon: Builder;
  /** Lo que va por encima de la azotea. */
  sky: Group;
}

const HEDGE = '#3f8a57';
const LEAVES = ['#4fa268', '#3c8a59', '#6cbb74', '#2f7a45'];
const DARK = '#2a2740';

/** La sección que hay a una altura: la fachada no siempre llega arriba con el mismo ancho. */
const sectionAt = (b: Body, y: number): Section | undefined =>
  b.sections.find((s) => y >= s.from && y <= s.to) ?? b.sections.at(-1);
const frontAt = (b: Body, y: number) => {
  const outline = sectionAt(b, y)?.outline ?? [];
  const z = Math.max(...outline.map((p) => p[1]));
  // El ancho de la cara de delante, sin las esquinas cortadas o redondeadas.
  const wide = Math.max(...outline.filter((p) => z - p[1] < 0.6).map((p) => Math.abs(p[0])));
  return { z, wide };
};

const EXTRAS: Record<TowerExtra, (b: Body, d: Dressing) => void> = {
  garden: ({ rng }, { ground }) => {
    for (const side of [-1, 1]) {
      for (let k = -2; k <= 2; k++) {
        if (k % 2) ground.box(0.9, 0.7, 2, HEDGE, side * 8.4, 0.35, k * 2.3);
        else tree(ground, side * 8.5, k * 2.3, rng);
      }
      ground.box(0.7, 0.3, 1.6, '#d9a56c', side * 8.4, 0.3, 6.6);
    }
  },
  fountain: ({ trim }, { ground, neon }) => {
    const [x, z] = [4.6, 8.7];
    ground.geometry(new CylinderGeometry(1.25, 1.35, 0.45, 20), '#efeaf7', x, 0.22, z);
    neon.geometry(new CylinderGeometry(1.08, 1.08, 0.06, 20), '#5fc8ff', x, 0.46, z);
    ground.geometry(new CylinderGeometry(0.14, 0.2, 1.1, 10), '#efeaf7', x, 0.75, z);
    ground.geometry(new CylinderGeometry(0.55, 0.25, 0.2, 16), trim, x, 1.3, z);
    neon.geometry(new ConeGeometry(0.16, 1, 8), '#bfeaff', x, 1.85, z);
  },
  flags: ({ trim, tint }, { ground }) => {
    [trim, '#ffffff', tint].forEach((color, k) => {
      const x = -6.4 + k * 1.3;
      ground.geometry(new CylinderGeometry(0.05, 0.07, 5.4, 8), '#e6e0f6', x, 2.7, 8.9);
      ground.box(1.05, 0.72, 0.04, color, x + 0.56, 4.9, 8.9);
      ground.geometry(new SphereGeometry(0.11, 8, 6), '#ffd24a', x, 5.45, 8.9);
    });
  },
  cafe: ({ trim }, { ground }) => {
    for (const [k, x] of [-2.6, 0.2].entries()) {
      const z = 8.8 + (k % 2) * 0.4;
      ground.geometry(new ConeGeometry(1.05, 0.55, 8), k % 2 ? '#fff6ec' : trim, x, 2.05, z);
      ground.geometry(new CylinderGeometry(0.05, 0.05, 1.9, 6), '#8b7a6a', x, 0.95, z);
      ground.geometry(new CylinderGeometry(0.45, 0.45, 0.07, 14), '#e2b183', x, 0.75, z);
      for (const side of [-1, 1]) ground.box(0.32, 0.45, 0.32, '#b98149', x + side * 0.75, 0.22, z);
    }
  },
  sign: (b, { wall, neon }) => {
    const top = b.height - 1.6;
    const tall = Math.min(8, top - 15.5);
    const y = top - tall / 2;
    const { z, wide } = frontAt(b, y);
    const x = wide * 0.72;
    wall.box(0.5, tall, 1.7, DARK, x, y, z + 0.85);
    // Un rótulo que no dice nada: marcas de luz, sin texto que alguien pueda leer mal.
    const marks = Math.floor(tall / 1.25);
    for (let k = 0; k < marks; k++) {
      const at = y + tall / 2 - 0.75 - k * 1.25;
      const color = k % 2 ? '#ffffff' : b.trim;
      for (const side of [-1, 1]) {
        const face = x + side * 0.27;
        neon.box(0.05, 0.8, 0.16, color, face, at, z + 0.45 + (k % 2) * 0.35);
        neon.box(0.05, 0.16, 0.95, color, face, at + (k % 3 === 0 ? 0.32 : -0.32), z + 0.85);
      }
    }
    neon.box(0.56, 0.12, 1.8, b.trim, x, y + tall / 2 + 0.06, z + 0.85);
  },
  screen: (b, { wall, neon }) => {
    const y = Math.min(b.height - 3.2, 19.5);
    const { z, wide } = frontAt(b, y);
    const [w, h] = [Math.min(6.4, wide * 1.5), 3.6];
    const x = -wide * 0.18;
    wall.box(w + 0.4, h + 0.4, 0.3, DARK, x, y, z + 0.15);
    neon.box(w, h, 0.06, '#2b3a8c', x, y, z + 0.32);
    // Una gráfica que sube: es lo que mira una oficina.
    for (let k = 0; k < 7; k++) {
      const bar = 0.5 + ((k * 37) % 11) / 11 + k * 0.22;
      const color = k === 6 ? b.trim : '#7fe3ff';
      neon.box(
        w * 0.09,
        bar,
        0.05,
        color,
        x - w * 0.39 + k * w * 0.13,
        y - h / 2 + 0.35 + bar / 2,
        z + 0.37,
      );
    }
  },
  vines: (b, { wall }) => {
    const { rng } = b;
    for (let k = 0; k < 90; k++) {
      const y = 2.8 + rng.next() ** 1.5 * (b.height * 0.8 - 2.8);
      const { z, wide } = frontAt(b, y);
      // Más tupida abajo y pegada a una esquina.
      const x = -wide + rng.next() * wide * (1.5 - y / b.height);
      const leaf = new IcosahedronGeometry(0.35 + rng.next() * 0.4, 0).scale(1, 1, 0.55);
      wall.geometry(leaf, rng.pick(LEAVES), x, y, z + 0.08);
    }
  },
  lights: (b, { neon }) => {
    for (const s of b.sections) {
      const step = Math.max(1, Math.round(s.outline.length / 8));
      const from = Math.max(s.from, 3.1);
      s.outline.forEach(([x, z], i) => {
        if (i % step) return;
        neon.box(0.16, s.to - from, 0.16, b.trim, x * 1.012, (from + s.to) / 2, z * 1.012);
      });
    }
  },
  balloon: ({ trim }, { sky }) => {
    const b = new Builder(trim);
    const [x, y, z] = [6.5, 9.5, 2];
    const skin = new Color(trim);
    for (let k = 0; k < 8; k++) {
      const slice = new SphereGeometry(2.7, 4, 12, (k / 8) * Math.PI * 2, Math.PI / 4);
      const color = k % 2 ? '#fff6ec' : `#${skin.getHexString()}`;
      b.geometry(slice.scale(1, 1.12, 1), color, x, y, z);
    }
    b.geometry(new ConeGeometry(1.5, 1.7, 12).rotateX(Math.PI), '#fff6ec', x, y - 3.1, z);
    b.box(0.9, 0.7, 0.9, '#a8754c', x, y - 4.9, z);
    for (const [dx, dz] of [
      [-0.4, -0.4],
      [0.4, 0.4],
    ] as const) {
      b.box(0.04, 1.2, 0.04, '#6b4a3a', x + dx, y - 4.1, z + dz);
    }
    sky.add(b.mesh(new MeshBasicMaterial({ vertexColors: true })));
  },
  beams: ({ trim, sunny }, { sky }) => {
    if (sunny) return;
    const light = new MeshBasicMaterial({
      color: trim,
      transparent: true,
      opacity: 0.13,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    for (const side of [-1, 1]) {
      const cone = new CylinderGeometry(2.6, 0.25, 26, 18, 1, true).translate(0, 13, 0);
      const beam = new Mesh(cone.rotateZ(-side * 0.3).rotateX(0.12), light);
      beam.position.set(side * 3.4, 0.4, 3.4);
      sky.add(beam);
    }
  },
  rings: (b, { neon }) => {
    // Aros de luz que abrazan la torre, cada uno un poco más arriba.
    const reach = Math.max(
      ...b.sections.flatMap((s) => s.outline.map(([x, z]) => Math.hypot(x, z))),
    );
    for (const k of [0.62, 0.76, 0.9]) {
      const ring = new TorusGeometry(reach + 0.55, 0.13, 8, 48).rotateX(Math.PI / 2 + 0.08);
      neon.geometry(ring, b.trim, 0, b.height * k, 0);
    }
  },
  solar: (b, { wall }) => {
    const y = b.height * 0.55;
    const { z, wide } = frontAt(b, y);
    for (let row = 0; row < 3; row++) {
      for (let c = 0; c < 3; c++) {
        const panel = new BoxGeometry(wide * 0.52, 0.08, 1.15).rotateX(0.55);
        wall.geometry(panel, '#22356e', (c - 1) * wide * 0.58, y - 3 + row * 2.6, z + 0.5);
        const edge = new BoxGeometry(wide * 0.54, 0.05, 0.08).rotateX(0.55);
        wall.geometry(edge, '#dfe3ea', (c - 1) * wide * 0.58, y - 3.28 + row * 2.6, z + 1);
      }
    }
  },
};

/** Lo que se añade a una torre. Va aparte de su forma: cualquier accesorio vale para cualquiera. */
export function dress(extras: readonly TowerExtra[], body: Body, solid: Material) {
  const d: Dressing = {
    ground: new Builder(body.trim),
    wall: new Builder(body.trim),
    neon: new Builder(body.trim),
    sky: new Group(),
  };
  for (const extra of new Set(extras)) EXTRAS[extra](body, d);
  const clip = { clippingPlanes: [body.cut] };
  const walls = solid.clone();
  walls.setValues(clip);
  const lit = new MeshBasicMaterial({ vertexColors: true, ...clip });
  const mesh = (b: Builder, material: Material) => (b.vertices ? b.mesh(material) : null);
  return {
    ground: mesh(d.ground, solid),
    wall: mesh(d.wall, walls),
    neon: mesh(d.neon, lit),
    sky: d.sky,
  };
}
