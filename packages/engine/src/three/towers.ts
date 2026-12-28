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
  TorusGeometry,
  Vector2,
} from 'three';
import type { TowerFacade, TowerLook, TowerShape } from '@myzum/shared';
import type { Rng } from '../core/rng.ts';
import type { Builder } from './builder.ts';

/** Alto de una planta en la fachada. */
const FLOOR = 1.6;
type Outline = [number, number][];
export type Facade = TowerFacade;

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

/** Círculo o polígono regular. Con pocos lados, con una cara mirando al frente. */
function regular(r: number, sides: number): Outline {
  return Array.from({ length: sides }, (_, i) => {
    const a = ((i + 0.5) / sides) * Math.PI * 2 - Math.PI / 2;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
}
const turned = (outline: Outline, a: number): Outline =>
  outline.map(([x, z]) => [x * Math.cos(a) - z * Math.sin(a), z * Math.cos(a) + x * Math.sin(a)]);

/** Un edificio distinto por forma. Con más proyectos se repiten, con otra altura y otro tono. */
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
  twist: {
    // Torsión: por encima de la oficina, cada tramo gira un poco más.
    sections: [
      { outline: rect(HULL + 3, HULL + 3, 0.6), from: 0, to: 18 },
      ...Array.from({ length: 9 }, (_, i) => ({
        outline: turned(rect(HULL + 1.6 - i * 0.35, HULL + 1.6 - i * 0.35, 0.6), (i + 1) * 0.13),
        from: 18 + i * 2,
        to: 20 + i * 2,
      })),
    ],
    facade: 'bands',
    tint: '#a8b8f8',
    crown: (b, accent) => {
      const at = new BoxGeometry(HULL - 3, 1.2, HULL - 3).rotateY(-1.25);
      b.geometry(at, '#eef0ff', 0, 0.6, 0);
      b.geometry(new ConeGeometry(2.6, 6.5, 4), accent, 0, 4.4, 0);
    },
  },
  drum: {
    // Tambor: redonda, con un anillo y una cúpula.
    sections: [{ outline: regular(7.3, 28), from: 0, to: 27 }],
    facade: 'bands',
    tint: '#8fd4d9',
    crown: (b, accent) => {
      b.geometry(new CylinderGeometry(7.5, 7.5, 0.7, 28), accent, 0, 0.35, 0);
      b.geometry(new CylinderGeometry(5.6, 6.2, 1.4, 28), '#eef7f8', 0, 1.3, 0);
      const dome = new SphereGeometry(5, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.72, 1);
      b.geometry(dome, '#c9eef2', 0, 2, 0);
      for (let i = 0; i < 8; i++) {
        const rib = new BoxGeometry(0.16, 0.3, 5).translate(0, 0, 0);
        b.geometry(rib, accent, 0, 5.55, 0, (i / 8) * Math.PI);
      }
      b.box(0.2, 3, 0.2, '#ffffff', 0, 7, 0);
    },
  },
  steps: {
    // Escalones: como los rascacielos de los años treinta.
    sections: [
      { outline: rect(HULL + 4.6, HULL + 4.2), from: 0, to: 18 },
      { outline: rect(HULL + 1.6, HULL + 1.2), from: 18, to: 27 },
      { outline: rect(HULL - 1.6, HULL - 2), from: 27, to: 35 },
      { outline: rect(HULL - 4.6, HULL - 5), from: 35, to: 41 },
    ],
    facade: 'fins',
    tint: '#e8cf9f',
    crown: (b, accent) => {
      b.box(4.4, 1, 4, accent, 0, 0.5, 0);
      b.box(3, 1.4, 2.6, '#f7ecd4', 0, 1.7, 0);
      b.geometry(new ConeGeometry(1, 5.6, 8), accent, 0, 5.2, 0);
      b.box(0.14, 3, 0.14, '#fff8e8', 0, 9, 0);
    },
  },
  clock: {
    // Reloj: una esfera en cada cara y tejado a cuatro aguas.
    sections: [
      { outline: rect(HULL + 3, HULL + 3, 0.7), from: 0, to: 22 },
      { outline: rect(HULL - 1.4, HULL - 1.4, 0.4), from: 22, to: 31 },
    ],
    facade: 'grid',
    tint: '#d9a08a',
    crown: (b, accent) => {
      const k = (HULL - 1.4) / 2;
      b.box(k * 2 + 0.8, 0.8, k * 2 + 0.8, '#f6e6da', 0, 0.4, 0);
      b.box(k * 2, 6.4, k * 2, '#c98f78', 0, 4, 0);
      for (let i = 0; i < 4; i++) {
        const turn = (i * Math.PI) / 2;
        const [x, z] = [Math.sin(turn), Math.cos(turn)];
        const face = (g: BufferGeometry, color: string, out: number) =>
          b.geometry(g, color, x * (k + out), 4.1, z * (k + out), turn);
        face(new CylinderGeometry(2.6, 2.6, 0.2, 28).rotateX(Math.PI / 2), accent, 0.08);
        face(new CylinderGeometry(2.25, 2.25, 0.2, 28).rotateX(Math.PI / 2), '#fffaf0', 0.16);
        face(new BoxGeometry(0.2, 1.7, 0.1).translate(0, 0.75, 0), '#3a3350', 0.32);
        face(new BoxGeometry(1.25, 0.2, 0.1).translate(0.5, 0, 0), '#3a3350', 0.32);
      }
      const roof = new ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4).scale(6.6, 5.2, 6.6);
      b.geometry(roof, accent, 0, 9.8, 0);
    },
  },
  helipad: {
    // Helipuerto: la plataforma sobresale y tiene su helicóptero.
    sections: [{ outline: rect(HULL + 2.6, HULL + 3.4, 2), from: 0, to: 29 }],
    facade: 'grid',
    tint: '#b4bfcf',
    crown: (b, accent) => {
      b.geometry(new CylinderGeometry(3, 4.2, 1.6, 12), '#8d97a8', 0, 0.8, 0);
      b.geometry(new CylinderGeometry(6.7, 6.3, 0.6, 28), '#4a5366', 0, 1.9, 0);
      b.geometry(new CylinderGeometry(5.6, 5.6, 0.05, 28), accent, 0, 2.23, 0);
      b.geometry(new CylinderGeometry(5.1, 5.1, 0.06, 28), '#4a5366', 0, 2.25, 0);
      for (const x of [-1.5, 1.5]) b.box(0.7, 0.07, 4.4, '#ffffff', x, 2.29, 0);
      b.box(2.6, 0.07, 0.7, '#ffffff', 0, 2.3, 0);
      const body = new SphereGeometry(1.15, 14, 10).scale(0.85, 0.9, 1.35);
      b.geometry(body, accent, 0, 3.9, 0.4);
      b.box(0.34, 0.34, 3.2, accent, 0, 4.1, -2.2);
      b.box(0.12, 1.3, 0.7, '#ffffff', 0, 4.6, -3.7);
      b.box(0.14, 0.7, 0.14, '#2f3646', 0, 5.1, 0.3);
      for (const turn of [0.5, 0.5 + Math.PI / 2]) {
        b.geometry(new BoxGeometry(7, 0.06, 0.3), '#2f3646', 0, 5.45, 0.3, turn);
      }
      for (const x of [-0.8, 0.8]) b.box(0.12, 0.12, 2.6, '#2f3646', x, 2.6, 0.4);
    },
  },
  crystal: {
    // Cristal: planta de seis lados y punta tallada.
    sections: [
      { outline: regular(7.9, 6), from: 0, to: 21 },
      { outline: regular(6.9, 6), from: 21, to: 34 },
    ],
    facade: 'fins',
    tint: '#c3a6f5',
    crown: (b, accent) => {
      b.geometry(new CylinderGeometry(4.6, 6.9, 3.4, 6), '#dccbff', 0, 1.7, 0);
      b.geometry(new ConeGeometry(4.6, 9.5, 6), accent, 0, 8.1, 0);
      for (const [x, z, h] of [
        [-4.2, 3, 5],
        [4.4, -2.6, 6.2],
        [3.4, 4, 3.6],
      ] as const) {
        b.geometry(new ConeGeometry(1.1, h, 5), '#eadfff', x, h / 2, z);
      }
    },
  },
  greenhouse: {
    // Invernadero: un jardín cubierto en lo alto.
    sections: [{ outline: rect(HULL + 3.6, HULL + 3.6, 1.2), from: 0, to: 22 }],
    facade: 'grid',
    tint: '#b9e3a4',
    crown: (b, accent, rng) => {
      const w = HULL + 1;
      b.box(w, 0.6, w, '#7b5b43', 0, 0.3, 0);
      for (let i = 0; i < 20; i++) {
        const leaf = new IcosahedronGeometry(0.8 + rng.next() * 0.9, 0);
        const at = () => (rng.next() - 0.5) * (w - 2.4);
        b.geometry(leaf, rng.pick(LEAVES), at(), 1.2 + rng.next() * 1.8, at());
      }
      // La estructura: arcos y correas. Sin cristal, que taparía las plantas.
      for (let i = 0; i <= 5; i++) {
        const z = (i / 5 - 0.5) * w;
        const arc = new TorusGeometry(w / 2, 0.13, 5, 18, Math.PI).scale(1, 0.86, 1);
        b.geometry(arc, i % 5 ? '#f4fff0' : accent, 0, 0.5, z);
      }
      for (const a of [0.12, 0.31, 0.5, 0.69, 0.88]) {
        const [x, y] = [Math.cos(a * Math.PI) * (w / 2), Math.sin(a * Math.PI) * (w / 2) * 0.86];
        b.box(0.14, 0.14, w, '#f4fff0', x, y + 0.5, 0);
      }
    },
  },
  stack: {
    // Bloques: tres cajas apiladas que no encajan del todo.
    sections: [
      { outline: rect(HULL + 3.4, HULL + 3.4), from: 0, to: 19 },
      { outline: rect(HULL, HULL + 1.6).map(([x, z]) => [x + 1.6, z - 0.8]), from: 19, to: 27 },
      { outline: rect(HULL + 1, HULL - 1.4).map(([x, z]) => [x - 1, z + 1.2]), from: 27, to: 35 },
    ],
    facade: 'grid',
    tint: '#f6b26b',
    crown: (b, accent) => {
      const [x, z] = [-1, 1.2];
      b.box(HULL + 1.4, 0.5, HULL - 1, accent, x, 0.25, z);
      b.box(3.4, 1.8, 3, '#fff1df', x - 2.4, 1.4, z - 1.2);
      b.geometry(new CylinderGeometry(1.3, 1.3, 2.6, 16), '#c9803e', x + 3, 1.8, z + 1);
      b.geometry(new ConeGeometry(1.5, 1, 16), accent, x + 3, 3.6, z + 1);
      for (const [dx, dz] of [
        [-0.8, -0.8],
        [0.8, 0.8],
      ] as const) {
        b.box(0.14, 1, 0.14, '#6b4a3a', x + 3 + dx, 0.6, z + 1 + dz);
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

/** Planta en la que se abre la oficina, más lo que necesita la primera sección para taparla. */
const LEAST = 17;
/** Cuánto crece o mengua una torre. Las repetidas cambian un poco; la altura elegida, bastante más. */
export function growth(design: Design, look: TowerLook, lap: number, index: number): number {
  const varied = lap === 0 ? 0 : ((lap * 5 + index * 3) % 7) - 3;
  const chosen = look.height === 'tall' ? 10 : look.height === 'low' ? -8 : varied;
  const first = design.sections[0]?.to ?? LEAST;
  return Math.max(chosen, LEAST - first);
}
