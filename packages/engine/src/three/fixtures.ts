import { BoxGeometry, ConeGeometry, CylinderGeometry, SphereGeometry } from 'three';
import type { FixtureKind } from '../core/preset.ts';
import type { Builder } from './builder.ts';

/** Colores del comedor y de la recepción: roble, cuero, hoja, y salvia sobre blanco. */
const OAK = '#d9a56c';
const OAK_DARK = '#b98149';
const LEATHER = '#6b655c';
const STEEL = '#3b4150';
const SAGE = '#8c9a80';
const WHITE = '#f3f2ee';
const GLOW = '#fff6dc';
const BRONZE = '#5b4637';
const LEAVES = ['#2f7a45', '#3f9456', '#57ab63', '#7cc070', '#276a3d'];

/** Lo que ocupa en la escena: ya en sus unidades, y girado. */
export interface Spot {
  x: number;
  z: number;
  w: number;
  d: number;
  rot: number;
}

/** Siempre las mismas hojas en el mismo sitio: que no bailen al volver a montar la oficina. */
const wobble = (k: number) => {
  const v = Math.sin(k * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Muebles hechos por código, que no se mueven ni se encienden. */
export const FIXTURES: Record<FixtureKind, (b: Builder, s: Spot) => void> = {
  round: (b, { x, z, w }) => {
    const r = w * 0.62;
    b.geometry(new CylinderGeometry(r, r, 0.035, 28), OAK, x, 0.4, z);
    b.geometry(new CylinderGeometry(0.03, 0.03, 0.38, 10), STEEL, x, 0.2, z);
    b.geometry(new CylinderGeometry(r * 0.45, r * 0.5, 0.02, 20), STEEL, x, 0.012, z);
    b.geometry(new CylinderGeometry(0.035, 0.028, 0.07, 10), WHITE, x + 0.12, 0.45, z - 0.06);
  },
  table: (b, { x, z, w, d }) => {
    b.box(w * 0.86, 0.035, d * 0.94, OAK, x, 0.4, z);
    for (const k of [-1, 1]) b.box(w * 0.5, 0.38, 0.04, STEEL, x, 0.2, z + k * d * 0.34);
    b.geometry(new CylinderGeometry(0.1, 0.07, 0.03, 14), WHITE, x, 0.435, z - d * 0.2);
  },
  chair: (b, { x, z, rot }) => {
    const [fx, fz] = [Math.sin(rot), Math.cos(rot)];
    b.geometry(new BoxGeometry(0.27, 0.025, 0.26), OAK, x, 0.225, z, rot);
    b.geometry(new BoxGeometry(0.27, 0.2, 0.025), OAK, x - fx * 0.14, 0.38, z - fz * 0.14, rot);
    for (const [a, c] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ] as const) {
      const [dx, dz] = [a * 0.1, c * 0.1];
      b.box(0.022, 0.22, 0.022, OAK_DARK, x + dx * fz + dz * fx, 0.11, z - dx * fx + dz * fz);
    }
  },
  bench: (b, { x, z, w, d, rot }) => {
    const [fx, fz] = [Math.round(Math.sin(rot)), Math.round(Math.cos(rot))];
    b.box(w * 0.92, 0.12, d * 0.98, LEATHER, x, 0.17, z);
    b.box(w * 0.84, 0.1, d * 0.9, OAK_DARK, x, 0.05, z);
    // El respaldo, a la espalda de quien se sienta.
    const [bw, bd] = fx ? [0.09, d * 0.98] : [w * 0.98, 0.09];
    b.box(bw, 0.34, bd, LEATHER, x - fx * w * 0.42, 0.32, z - fz * d * 0.42);
  },
  vending: (b, { x, z }) => {
    b.box(0.44, 0.98, 0.4, STEEL, x, 0.49, z - 0.03);
    b.box(0.3, 0.6, 0.02, '#cfe6ff', x - 0.04, 0.6, z + 0.18);
    for (let row = 0; row < 4; row++) {
      for (let c = 0; c < 3; c++) {
        const color = ['#ff8a5c', '#ffd24a', '#7ee6a1', '#8ff0ff'][(row + c) % 4] ?? WHITE;
        b.box(0.06, 0.08, 0.02, color, x - 0.14 + c * 0.1, 0.4 + row * 0.14, z + 0.195);
      }
    }
    b.box(0.05, 0.16, 0.02, GLOW, x + 0.16, 0.62, z + 0.18);
  },
  green: (b, { x, z, w, d }) => {
    const back = z - d / 2 + 0.07;
    b.box(w * 0.98, 0.95, 0.08, '#24492f', x, 0.475, back);
    const count = Math.round(w * 34);
    for (let k = 0; k < count; k++) {
      const [px, py] = [wobble(k) - 0.5, wobble(k + 500)];
      const size = 0.055 + wobble(k + 900) * 0.05;
      const color = LEAVES[k % LEAVES.length] ?? '#3f9456';
      const out = back + 0.05 + wobble(k + 300) * 0.06;
      b.geometry(new SphereGeometry(size, 5, 4), color, x + px * w * 0.94, 0.05 + py * 0.9, out);
    }
    b.box(w * 0.98, 0.07, 0.2, OAK, x, 0.035, back + 0.06);
  },
  palm: (b, { x, z }) => {
    b.geometry(new CylinderGeometry(0.15, 0.12, 0.24, 18), '#2b2d33', x, 0.12, z);
    b.geometry(new CylinderGeometry(0.152, 0.152, 0.02, 18), '#b98149', x, 0.05, z);
    b.geometry(new CylinderGeometry(0.018, 0.028, 0.5, 8), '#7a5a3a', x, 0.48, z);
    for (let k = 0; k < 11; k++) {
      const turn = (k / 11) * Math.PI * 2;
      const lean = 0.9 + wobble(k) * 0.5;
      const leaf = new ConeGeometry(0.05, 0.42, 4);
      leaf.scale(1, 1, 0.3);
      leaf.translate(0, 0.21, 0);
      leaf.rotateX(lean);
      b.geometry(
        leaf,
        LEAVES[k % LEAVES.length] ?? '#3f9456',
        x,
        0.68 + wobble(k + 40) * 0.1,
        z,
        turn,
      );
    }
  },
  rug: (b, { x, z, w, d }) => {
    b.box(w * 0.94, 0.012, d * 0.9, '#6d2440', x, 0.012, z);
    for (const k of [-1, 1]) {
      b.box(w * 0.86, 0.004, 0.018, '#d9a441', x, 0.02, z + k * d * 0.38);
      b.box(0.018, 0.004, d * 0.76, '#d9a441', x + k * w * 0.43, 0.02, z);
    }
  },
  counter: (b, { x, z, w, d }) => {
    const [left, front] = [x - w / 2, z + d / 2];
    // Panel de bronce detrás, con sus juntas.
    b.box(w, 1.05, 0.04, BRONZE, x, 0.525, z - d / 2 + 0.03);
    for (let k = 1; k < 4; k++) {
      b.box(0.012, 1.05, 0.05, '#2e221a', left + (w / 4) * k, 0.525, z - d / 2 + 0.035);
    }
    b.box(w, 0.012, 0.05, '#2e221a', x, 0.62, z - d / 2 + 0.035);
    // Mostrador en L: blanco y bajo de lado a lado, y encima el cuerpo salvia, que dobla la esquina.
    b.box(w * 0.98, 0.3, 0.26, WHITE, x, 0.17, front - 0.16);
    b.box(0.26, 0.3, d * 0.78, WHITE, left + w - 0.16, 0.17, z + d * 0.1);
    b.box(w * 0.66, 0.36, 0.3, SAGE, left + w * 0.66, 0.3, front - 0.15);
    b.box(0.3, 0.36, d * 0.6, SAGE, left + w - 0.15, 0.3, z + d * 0.19);
    // La luz que sale por debajo.
    b.box(w * 0.66, 0.025, 0.31, GLOW, left + w * 0.66, 0.11, front - 0.15);
    b.box(0.31, 0.025, d * 0.6, GLOW, left + w - 0.15, 0.11, z + d * 0.19);
    for (const k of [0.45, 0.75]) b.box(0.2, 0.13, 0.015, WHITE, left + w * k, 0.54, front - 0.2);
  },
};
