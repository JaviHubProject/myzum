import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
} from 'three';
import type { TowerLook, TowerShape } from '@myzum/shared';
import type { Rng } from '../core/rng.ts';
import type { Builder } from './builder.ts';

/** Alto de una planta en la fachada. */
const FLOOR = 1.6;
type Outline = [number, number][];
export type Facade = 'grid' | 'bands' | 'fins';

export interface Section {
  outline: Outline;
  from: number;
  to: number;
}
export interface Design {
  sections: Section[];
  facade: Facade;
  tint: string;
  /** Dibuja la azotea, con el origen en la cota del tejado. */
  crown: (b: Builder, accent: string, rng: Rng) => void;
}

/** Rectángulo, con las esquinas cortadas si se pide. */
function rect(w: number, d: number, cut = 0): Outline {
  const [x, z] = [w / 2, d / 2];
  if (!cut) {
    return [
      [x, -z],
      [x, z],
      [-x, z],
      [-x, -z],
    ];
  }
  return [
    [x, -z + cut],
    [x, z - cut],
    [x - cut, z],
    [-x + cut, z],
    [-x, z - cut],
    [-x, -z + cut],
    [-x + cut, -z],
    [x - cut, -z],
  ];
}

function rounded(w: number, d: number, r: number, steps = 8): Outline {
  const out: Outline = [];
  const corners = [
    [1, -1, -90],
    [1, 1, 0],
    [-1, 1, 90],
    [-1, -1, 180],
  ] as const;
  for (const [sx, sz, start] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = ((start + (i / steps) * 90) * Math.PI) / 180;
      out.push([sx * (w / 2 - r) + Math.cos(a) * r, sz * (d / 2 - r) + Math.sin(a) * r]);
    }
  }
  return out;
}

export function flat(outline: Outline, y = 0): BufferGeometry {
  const g = new ShapeGeometry(new Shape(outline.map(([x, z]) => new Vector2(x, -z))));
  return g.rotateX(-Math.PI / 2).translate(0, y, 0);
}

/** Prismas de fachada, con la textura medida en metros para que las ventanas no se estiren. */
export function shaft(sections: readonly Section[]): BufferGeometry {
  const [p, n, u]: [number[], number[], number[]] = [[], [], []];
  for (const { outline, from, to } of sections) {
    let run = 0;
    outline.forEach(([ax, az], i) => {
      const [bx, bz] = outline[(i + 1) % outline.length] ?? [ax, az];
      const length = Math.hypot(bx - ax, bz - az) || 1;
      const [nx, nz] = [(bz - az) / length, -(bx - ax) / length];
      const [u0, u1] = [run / 10, (run + length) / 10];
      const [v0, v1] = [from / (16 * FLOOR), to / (16 * FLOOR)];
      run += length;
      const quad = [
        [ax, from, az, u0, v0],
        [ax, to, az, u0, v1],
        [bx, to, bz, u1, v1],
        [ax, from, az, u0, v0],
        [bx, to, bz, u1, v1],
        [bx, from, bz, u1, v0],
      ] as const;
      for (const [x, y, z, uu, vv] of quad) {
        p.push(x, y, z);
        n.push(nx, 0, nz);
        u.push(uu, vv);
      }
    });
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new Float32BufferAttribute(u, 2));
  return g;
}

const HULL = 10; // lado de la planta de una oficina
const LEAVES = ['#5fbf6d', '#3f9d55', '#8ad07a'];

/** Seis edificios distintos. Con más proyectos se repiten, con otra altura y otro tono. */
const DESIGNS: Record<TowerShape, Design> = {
  spire: {
    // Aguja: retranqueo y pirámide.
    sections: [
      { outline: rect(HULL + 3, HULL + 4, 1.6), from: 0, to: 33 },
      { outline: rect(HULL + 0.6, HULL + 1.6, 1.6), from: 33, to: 45 },
    ],
    facade: 'grid',
    tint: '#c9c2f2',
    crown: (b, accent) => {
      b.box(HULL - 0.4, 1.1, HULL + 0.4, '#e9e2ff', 0, 0.55, 0);
      const cone = new ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4).scale(6.2, 7.4, 6.8);
      b.geometry(cone, accent, 0, 4.8, 0);
      b.box(0.25, 4, 0.25, '#f4f1ff', 0, 10, 0);
    },
  },
  prow: {
    // Proa: planta redondeada con lamas.
    sections: [{ outline: rounded(HULL + 4, HULL + 3, 4.4), from: 0, to: 31 }],
    facade: 'bands',
    tint: '#f0b49c',
    crown: (b, accent) => {
      b.box(HULL - 3, 1.3, HULL - 3, '#f3e4da', 0, 0.65, 0);
      for (let i = -3; i <= 3; i++) b.box(0.35, 0.9, HULL - 1, accent, i * 1.5, 1.75, 0);
      b.geometry(new CylinderGeometry(1.5, 1.5, 0.3, 20), '#f7efe8', 0, 2.4, 0);
    },
  },
  antenna: {
    // Nodo: antenas y parabólica.
    sections: [{ outline: rect(HULL + 2.6, HULL + 2.6, 0.5), from: 0, to: 26 }],
    facade: 'fins',
    tint: '#9fc0f5',
    crown: (b, accent) => {
      b.box(HULL - 1, 1.6, HULL - 2, '#c9d6ee', 0, 0.8, 0);
      for (const x of [-3.6, -1.2, 1.2, 3.6]) {
        b.geometry(new CylinderGeometry(0.8, 0.8, 0.5, 16), '#8ea3c7', x, 1.85, -1);
      }
      b.box(0.22, 9, 0.22, '#f3f6ff', -3.8, 4.5, 3.8);
      for (const y of [3, 5, 7]) b.box(1.6, 0.12, 0.12, '#f3f6ff', -3.8, y, 3.8);
      const dish = new SphereGeometry(1.5, 16, 8, 0, Math.PI * 2, 0, 1.1).rotateX(Math.PI * 0.8);
      b.geometry(dish, accent, 3.2, 3.6, 3.4);
    },
  },
  terrace: {
    // Terrazas: dos cuerpos y un jardín arriba.
    sections: [
      { outline: rect(HULL + 4.4, HULL + 4.4, 0.8), from: 0, to: 19 },
      { outline: rect(HULL + 2, HULL + 2, 0.8), from: 19, to: 29 },
    ],
    facade: 'bands',
    tint: '#a9dcb8',
    crown: (b, accent, rng) => {
      b.box(HULL + 0.2, 0.3, HULL + 0.2, accent, 0, 0.15, 0);
      b.box(HULL - 0.6, 0.5, HULL - 0.6, '#7b5b43', 0, 0.25, 0);
      for (let i = 0; i < 14; i++) {
        const leaf = new IcosahedronGeometry(0.6 + rng.next() * 0.55, 0);
        const at = () => (rng.next() - 0.5) * (HULL - 0.5);
        b.geometry(leaf, rng.pick(LEAVES), at(), 0.7, at());
      }
    },
  },
  sail: {
    // Vela: tejado en diagonal.
    sections: [{ outline: rect(HULL + 2.4, HULL + 2.4), from: 0, to: 33 }],
    facade: 'fins',
    tint: '#f0a3b8',
    crown: (b, accent) => {
      const k = (HULL + 2.4) / 2;
      const v = [
        [-k, 0, -k],
        [k, 0, -k],
        [k, 0, k],
        [-k, 0, k],
        [-k, 9, -k],
        [-k, 9, k],
      ];
      const faces = [3, 2, 5, 1, 0, 4, 4, 5, 2, 4, 2, 1, 0, 3, 5, 0, 5, 4];
      const g = new BufferGeometry();
      g.setAttribute(
        'position',
        new Float32BufferAttribute(
          faces.flatMap((i) => v[i] ?? []),
          3,
        ),
      );
      g.computeVertexNormals();
      b.geometry(g, accent, 0, 0, 0);
    },
  },
  pineapple: {
    // Piña: tres coronas de hojas.
    sections: [{ outline: rect(HULL + 3, HULL + 3, 3.1), from: 0, to: 23 }],
    facade: 'grid',
    tint: '#ffd978',
    crown: (b, accent) => {
      b.geometry(new CylinderGeometry(3.6, 4, 0.6, 8), accent, 0, 0.3, 0);
      for (let ring = 0; ring < 3; ring++) {
        for (let i = 0; i < 8; i++) {
          const turn = ((i + ring * 0.5) / 8) * Math.PI * 2;
          const leaf = new ConeGeometry(0.75 - 0.12 * ring, 4.2 + ring * 1.2, 4)
            .translate(0, 2, 0)
            .rotateZ(-0.62 + 0.24 * ring)
            .rotateY(turn);
          const r = 2.1 - 0.7 * ring;
          const color = ring % 2 ? '#3f9d55' : '#57b868';
          b.geometry(leaf, color, Math.cos(turn) * r, 0.2, -Math.sin(turn) * r);
        }
      }
    },
  },
};

/** El orden en que se reparten entre los proyectos que no eligen. */
export const SHAPES = Object.keys(DESIGNS) as TowerShape[];
const shapeAt = (looks: readonly TowerLook[], i: number): TowerShape =>
  looks[i]?.shape ?? SHAPES[i % SHAPES.length] ?? 'spire';

/** Diseño de una torre y cuántas iguales hay antes: las repetidas cambian de altura y tono. */
export function designOf(looks: readonly TowerLook[], i: number): { design: Design; lap: number } {
  const shape = shapeAt(looks, i);
  let lap = 0;
  for (let k = 0; k < i; k++) if (shapeAt(looks, k) === shape) lap += 1;
  return { design: DESIGNS[shape], lap };
}

/** Fachada de 8 módulos por 16 plantas: el color y, aparte, las ventanas encendidas. */
export function facadeTextures(style: Facade, rng: Rng): [CanvasTexture, CanvasTexture] {
  const [W, H] = [256, 512];
  const make = () => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    return canvas;
  };
  const [wall, lit] = [make(), make()];
  const [x, e] = [wall.getContext('2d'), lit.getContext('2d')];
  if (x && e) {
    x.fillStyle = '#6f7f9c';
    x.fillRect(0, 0, W, H);
    e.fillStyle = '#000';
    e.fillRect(0, 0, W, H);
    for (let floor = 0; floor < 16; floor++) {
      const busy = rng.next();
      for (let m = 0; m < 8; m++) {
        const [X, Y] = [m * 32, floor * 32];
        const pane: [number, number, number, number] =
          style === 'fins'
            ? [X + 7, Y + 1, 18, 30]
            : style === 'bands'
              ? [X, Y + 9, 32, 20]
              : [X + 3, Y + 5, 26, 23];
        const g = 0.55 + rng.next() * 0.2;
        x.fillStyle = `rgb(${190 * g}, ${214 * g}, ${245 * g})`;
        x.fillRect(...pane);
        if (rng.next() >= 0.2 + busy * 0.45) continue;
        e.fillStyle =
          rng.next() < 0.75
            ? `rgba(255, ${190 + rng.next() * 40}, ${110 + rng.next() * 50}, ${0.45 + rng.next() * 0.55})`
            : `rgba(190, 220, 255, ${0.35 + rng.next() * 0.4})`;
        e.fillRect(...pane);
      }
    }
    x.fillStyle = '#e2e7f3';
    if (style === 'fins') for (let m = 0; m < 8; m++) x.fillRect(m * 32, 0, 4, H);
    if (style === 'bands') for (let f = 0; f < 16; f++) x.fillRect(0, f * 32, W, 7);
  }
  return [wall, lit].map((canvas) => {
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = 8;
    return t;
  }) as [CanvasTexture, CanvasTexture];
}

/** Mismo edificio, otro tono: para que dos iguales no se confundan. */
export function shade(tint: string, turn: number): string {
  const c = new Color(tint);
  return `#${c.offsetHSL(turn, 0, 0).getHexString()}`;
}

export const tree = (b: Builder, x: number, z: number, rng: Rng): void => {
  b.geometry(new BoxGeometry(0.18, 0.9, 0.18), '#6b4a3a', x, 0.45, z);
  const crown = new IcosahedronGeometry(0.75 + rng.next() * 0.45, 0);
  b.geometry(crown, rng.pick(['#4fa268', '#3c8a59', '#6cbb74']), x, 1.5, z);
};
