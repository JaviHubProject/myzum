import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import type { BufferGeometry } from 'three';
import type { FixtureKind } from '../core/preset.ts';
import type { Builder } from './builder.ts';
import type { Spot } from './fixtures.ts';

/** Piezas del catálogo que Kenney no tiene (ADR 0047). Todas miran al frente (+z). */
const STEEL = '#3b4150';
const DARK = '#20242f';
const SILVER = '#aab3c5';
const WHITE = '#f3f2ee';
const OAK = '#d9a56c';
const OAK_DARK = '#a9713f';
const CYAN = '#8ff0ff';
const GOLD = '#ffcf4a';
const CORAL = '#ff8a5c';
const RED = '#e2475c';
const GREEN = '#7ee6a1';
const BLUE = '#5b7fe0';
const PURPLE = '#8a5bd1';
const LEAF = ['#2f7a45', '#3f9456', '#57ab63'] as const;

const tube = (r: number, h: number, top = r, sides = 16) => new CylinderGeometry(top, r, h, sides);
const ball = (r: number, detail = 12) => new SphereGeometry(r, detail, Math.max(6, detail - 4));
const leaf = (k: number) => LEAF[k % LEAF.length] ?? LEAF[0];
/** Inclinado hacia delante o hacia un lado antes de colocarlo. */
const tilt = (g: BufferGeometry, x: number, z = 0) => g.rotateX(x).rotateZ(z);

type Draw = (b: Builder, s: Spot) => void;
export const GADGETS = {
  standing: (b, { x, z: back, d }) => {
    b.box(0.86, 0.035, 0.4, OAK, x, 0.56, back);
    for (const k of [-1, 1]) {
      b.box(0.05, 0.54, 0.05, STEEL, x + k * 0.34, 0.28, back);
      b.box(0.06, 0.03, 0.36, STEEL, x + k * 0.34, 0.015, back);
    }
    b.box(0.42, 0.25, 0.02, DARK, x - 0.12, 0.77, back - 0.1);
    b.box(0.38, 0.21, 0.01, CYAN, x - 0.12, 0.77, back - 0.087);
    b.box(0.05, 0.08, 0.05, DARK, x - 0.12, 0.61, back - 0.11);
    b.box(0.26, 0.015, 0.1, WHITE, x - 0.12, 0.585, back + 0.08);
    b.geometry(tube(0.035, 0.08), CORAL, x + 0.28, 0.61, back);
    // La alfombrilla de quien trabaja de pie.
    b.box(0.44, 0.02, 0.34, STEEL, x - 0.25, 0.01, back + d);
  },
  printer: (b, { x, z }) => {
    b.box(0.42, 0.34, 0.38, WHITE, x, 0.17, z);
    b.box(0.44, 0.14, 0.4, SILVER, x, 0.41, z);
    b.box(0.3, 0.02, 0.12, DARK, x, 0.36, z + 0.17);
    b.box(0.26, 0.01, 0.16, '#ffffff', x, 0.375, z + 0.2);
    b.box(0.12, 0.02, 0.07, CYAN, x + 0.13, 0.49, z + 0.13);
    for (const y of [0.1, 0.22]) b.box(0.34, 0.012, 0.01, SILVER, x, y, z + 0.195);
  },
  podium: (b, { x, z }) => {
    b.box(0.36, 0.05, 0.32, OAK_DARK, x, 0.025, z);
    b.box(0.26, 0.5, 0.2, OAK, x, 0.29, z);
    b.geometry(tilt(new BoxGeometry(0.42, 0.03, 0.32), 0.35), OAK_DARK, x, 0.57, z);
    b.geometry(tube(0.008, 0.18, 0.008, 6), DARK, x + 0.1, 0.67, z - 0.05);
    b.geometry(ball(0.022, 8), DARK, x + 0.1, 0.77, z - 0.05);
  },
  mainframe: (b, { x, z, w }) => {
    const n = Math.round(w / 0.5);
    for (let k = 0; k < n; k++) {
      const cx = x - w / 2 + 0.25 + k * 0.5;
      b.box(0.48, 1.1, 0.42, DARK, cx, 0.55, z);
      b.box(0.4, 0.98, 0.01, STEEL, cx, 0.56, z + 0.213);
      for (let row = 0; row < 8; row++) {
        const on = (row * 5 + k * 3) % 4;
        const color = [GREEN, CYAN, GREEN, GOLD][on] ?? GREEN;
        b.box(0.26, 0.018, 0.01, color, cx - 0.04, 0.16 + row * 0.115, z + 0.222);
        b.box(0.03, 0.03, 0.01, on === 3 ? CORAL : GREEN, cx + 0.15, 0.16 + row * 0.115, z + 0.222);
      }
    }
    b.box(w * 0.99, 0.04, 0.44, BLUE, x, 1.12, z);
  },
  holo: (b, { x, z }) => {
    b.geometry(tube(0.42, 0.26, 0.36, 28), DARK, x, 0.13, z);
    b.geometry(tube(0.38, 0.02, 0.38, 28), CYAN, x, 0.27, z);
    b.geometry(tube(0.3, 0.025, 0.3, 28), DARK, x, 0.275, z);
    b.geometry(new IcosahedronGeometry(0.2, 1), CYAN, x, 0.66, z);
    for (const lean of [0.4, 1.2, 2.1]) {
      b.geometry(tilt(new TorusGeometry(0.29, 0.008, 6, 40), lean, lean / 3), BLUE, x, 0.66, z);
    }
  },
  dish: (b, { x, z }) => {
    b.geometry(tube(0.24, 0.05, 0.2, 20), STEEL, x, 0.025, z);
    b.geometry(tube(0.035, 0.5), SILVER, x, 0.28, z);
    const bowl = tube(0.12, 0.14, 0.42, 28);
    b.geometry(tilt(bowl, 0.8), WHITE, x, 0.68, z + 0.1);
    b.geometry(tilt(tube(0.37, 0.01, 0.37, 28), 0.8), SILVER, x, 0.733, z + 0.153);
    b.geometry(tilt(tube(0.01, 0.26, 0.01, 6), 0.8), STEEL, x, 0.82, z + 0.245);
    b.geometry(ball(0.04, 8), CORAL, x, 0.92, z + 0.34);
  },
  arm: (b, { x, z }) => {
    b.geometry(tube(0.19, 0.1, 0.16, 20), STEEL, x, 0.05, z);
    b.geometry(ball(0.09), CORAL, x, 0.15, z);
    b.geometry(tilt(tube(0.045, 0.38), -0.45), CORAL, x, 0.33, z - 0.09);
    b.geometry(ball(0.065), STEEL, x, 0.5, z - 0.17);
    b.geometry(tilt(tube(0.035, 0.36), 1.15), CORAL, x, 0.57, z - 0.01);
    b.geometry(ball(0.045), STEEL, x, 0.64, z + 0.15);
    for (const k of [-1, 1]) b.box(0.015, 0.12, 0.03, DARK, x + k * 0.035, 0.56, z + 0.16);
    b.box(0.06, 0.06, 0.06, GOLD, x, 0.5, z + 0.16);
  },
  maker: (b, { x, z }) => {
    b.box(0.4, 0.06, 0.38, DARK, x, 0.03, z);
    for (const k of [-1, 1]) b.box(0.03, 0.46, 0.03, SILVER, x + k * 0.18, 0.29, z - 0.1);
    b.box(0.4, 0.04, 0.06, DARK, x, 0.52, z - 0.1);
    b.box(0.36, 0.025, 0.03, SILVER, x, 0.34, z - 0.07);
    b.box(0.07, 0.09, 0.07, CORAL, x + 0.03, 0.33, z - 0.02);
    b.box(0.28, 0.015, 0.26, CYAN, x, 0.075, z + 0.02);
    b.geometry(new ConeGeometry(0.08, 0.17, 6), PURPLE, x + 0.02, 0.165, z + 0.02);
    b.geometry(tilt(tube(0.09, 0.05), Math.PI / 2), GREEN, x - 0.1, 0.62, z - 0.1);
  },
  drone: (b, { x, z }) => {
    b.geometry(tube(0.2, 0.04, 0.2, 24), DARK, x, 0.02, z);
    b.geometry(tube(0.15, 0.01, 0.15, 24), GOLD, x, 0.045, z);
    b.geometry(ball(0.09).scale(1.2, 0.6, 1), WHITE, x, 0.62, z);
    b.geometry(ball(0.03, 8), CYAN, x, 0.6, z + 0.08);
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) {
        const arm = new BoxGeometry(0.2, 0.016, 0.022).rotateY(-i * j * (Math.PI / 4));
        b.geometry(arm, STEEL, x + i * 0.1, 0.63, z + j * 0.1);
        b.geometry(tube(0.09, 0.008, 0.09, 18), SILVER, x + i * 0.17, 0.665, z + j * 0.17);
        b.geometry(tube(0.014, 0.05, 0.014, 8), DARK, x + i * 0.17, 0.645, z + j * 0.17);
      }
    }
  },
  videowall: (b, { x, z, w }) => {
    b.box(w * 0.98, 0.05, 0.3, STEEL, x, 0.025, z - 0.05);
    for (const k of [-1, 1]) b.box(0.05, 0.4, 0.05, STEEL, x + k * w * 0.35, 0.2, z - 0.08);
    b.box(w * 0.98, 0.84, 0.05, DARK, x, 0.72, z - 0.05);
    const cell = (w * 0.94) / 3;
    for (let c = 0; c < 3; c++) {
      for (let r = 0; r < 2; r++) {
        const [cx, cy] = [x + (c - 1) * cell, 0.52 + r * 0.4];
        b.box(cell * 0.94, 0.37, 0.01, '#16305c', cx, cy, z - 0.02);
        // Gráficas sin cifras: adorno, no datos.
        for (let k = 0; k < 5; k++) {
          const tall = 0.05 + ((k * 7 + c * 5 + r * 3) % 6) * 0.035;
          const color = [CYAN, GREEN, GOLD][(c + r) % 3] ?? CYAN;
          const at = cx - cell * 0.32 + k * cell * 0.16;
          b.box(cell * 0.09, tall, 0.008, color, at, cy - 0.14 + tall / 2, z - 0.012);
        }
      }
    }
  },
  water: (b, { x, z }) => {
    b.box(0.3, 0.6, 0.3, WHITE, x, 0.3, z);
    b.box(0.2, 0.14, 0.02, SILVER, x, 0.46, z + 0.15);
    b.box(0.03, 0.04, 0.04, BLUE, x - 0.05, 0.5, z + 0.17);
    b.box(0.03, 0.04, 0.04, RED, x + 0.05, 0.5, z + 0.17);
    b.geometry(tube(0.12, 0.26, 0.12, 20), '#8fd3f5', x, 0.75, z);
    b.geometry(tube(0.12, 0.06, 0.05, 20), '#8fd3f5', x, 0.91, z);
  },
  beanbag: (b, { x, z }) => {
    b.geometry(ball(0.24, 18).scale(1, 0.62, 1), PURPLE, x, 0.14, z);
    b.geometry(ball(0.17, 16).scale(1.1, 1, 0.7), PURPLE, x, 0.29, z - 0.1);
  },
  foosball: (b, { x, z, w }) => {
    b.box(w * 0.9, 0.16, 0.44, OAK_DARK, x, 0.36, z);
    b.box(w * 0.82, 0.01, 0.37, '#3f9456', x, 0.445, z);
    b.box(0.008, 0.012, 0.37, WHITE, x, 0.447, z);
    for (const i of [-1, 1]) {
      for (const j of [-1, 1]) b.box(0.05, 0.3, 0.05, DARK, x + i * w * 0.38, 0.15, z + j * 0.17);
    }
    for (let k = 0; k < 6; k++) {
      const at = x - w * 0.34 + k * w * 0.136;
      b.geometry(tilt(tube(0.008, 0.62, 0.008, 6), Math.PI / 2), SILVER, at, 0.5, z);
      for (const j of [-0.1, 0, 0.1]) b.box(0.03, 0.07, 0.03, k % 2 ? RED : BLUE, at, 0.485, z + j);
    }
  },
  pool: (b, { x, z, w, d }) => {
    b.box(w * 0.92, 0.12, d * 0.84, OAK_DARK, x, 0.34, z);
    b.box(w * 0.85, 0.01, d * 0.72, '#2f8f6b', x, 0.405, z);
    for (const i of [-1, 0, 1]) {
      for (const j of [-1, 1]) {
        b.geometry(tube(0.04, 0.02), DARK, x + i * w * 0.41, 0.405, z + j * d * 0.34);
        if (i) b.box(0.08, 0.28, 0.08, OAK, x + i * w * 0.4, 0.14, z + j * d * 0.32);
      }
    }
    const colors = [GOLD, BLUE, RED, PURPLE, CORAL, GREEN];
    colors.forEach((c, k) => {
      const row = k === 0 ? 0 : k < 3 ? 1 : 2;
      const across = k - (row * (row + 1)) / 2 - row / 2;
      b.geometry(ball(0.027, 8), c, x + w * 0.18 + row * 0.05, 0.435, z + across * 0.056);
    });
    b.geometry(ball(0.027, 8), WHITE, x - w * 0.22, 0.435, z + 0.03);
    const cue = tilt(tube(0.012, 0.9, 0.006, 8), 0, Math.PI / 2).rotateY(0.25);
    b.geometry(cue, OAK, x - w * 0.12, 0.43, z - d * 0.16);
  },
  treadmill: (b, { x, z, d }) => {
    b.box(0.4, 0.09, d * 0.9, STEEL, x, 0.06, z);
    b.box(0.3, 0.01, d * 0.84, DARK, x, 0.11, z);
    for (const k of [-1, 1]) {
      b.box(0.035, 0.56, 0.05, SILVER, x + k * 0.18, 0.36, z - d * 0.36);
      b.box(0.03, 0.03, 0.34, DARK, x + k * 0.18, 0.5, z - d * 0.2);
    }
    b.geometry(tilt(new BoxGeometry(0.42, 0.18, 0.03), -0.35), DARK, x, 0.7, z - d * 0.36);
    b.geometry(tilt(new BoxGeometry(0.26, 0.1, 0.01), -0.35), CYAN, x, 0.707, z - d * 0.34);
  },
  bike: (b, { x, z, d }) => {
    for (const k of [-1, 1]) {
      const wheel = new TorusGeometry(0.19, 0.02, 8, 28).rotateY(Math.PI / 2);
      b.geometry(wheel, DARK, x, 0.21, z + k * d * 0.29);
      b.geometry(tube(0.02, 0.05, 0.02, 8).rotateZ(Math.PI / 2), SILVER, x, 0.21, z + k * d * 0.29);
    }
    const bar = (len: number, lean: number, y: number, at: number) =>
      b.geometry(tilt(tube(0.017, len, 0.017, 8), lean), CORAL, x, y, z + at);
    bar(0.32, 0.95, 0.32, -0.1);
    bar(0.36, -0.6, 0.33, 0.1);
    bar(0.38, Math.PI / 2, 0.45, 0.01);
    bar(0.3, 0.35, 0.34, -0.2);
    bar(0.32, -0.3, 0.36, 0.26);
    b.box(0.09, 0.03, 0.16, DARK, x, 0.52, z - 0.2);
    b.box(0.34, 0.025, 0.025, DARK, x, 0.54, z + 0.2);
    b.box(0.2, 0.02, 0.03, STEEL, x, 0.18, z);
  },
  telescope: (b, { x, z }) => {
    for (let k = 0; k < 3; k++) {
      const turn = (k / 3) * Math.PI * 2;
      const leg = tilt(tube(0.014, 0.5, 0.014, 6), 0.38).rotateY(turn);
      b.geometry(leg, OAK_DARK, x + Math.sin(turn) * -0.09, 0.23, z + Math.cos(turn) * -0.09);
    }
    b.geometry(ball(0.045, 10), STEEL, x, 0.47, z);
    b.geometry(tilt(tube(0.055, 0.48, 0.075, 16), 1.05), WHITE, x, 0.56, z + 0.05);
    b.geometry(tilt(tube(0.08, 0.05, 0.08, 16), 1.05), GOLD, x, 0.67, z + 0.25);
    b.geometry(tilt(tube(0.03, 0.1, 0.03, 10), 1.05), DARK, x, 0.43, z - 0.18);
  },
  hedge: (b, { x, z, w }) => {
    b.box(w * 0.94, 0.16, 0.3, WHITE, x, 0.08, z);
    b.box(w * 0.88, 0.3, 0.24, LEAF[0], x, 0.31, z);
    for (let k = 0; k < 22; k++) {
      const [i, j] = [k % 11, k > 10 ? 1 : -1];
      const at = x - w * 0.41 + (i / 10) * w * 0.82;
      b.geometry(ball(0.07, 6), leaf(k), at, 0.36 + ((k * 7) % 5) * 0.028, z + j * 0.08);
    }
  },
  tree: (b, { x, z }) => {
    b.geometry(tube(0.24, 0.24, 0.3, 24), WHITE, x, 0.12, z);
    b.geometry(tube(0.27, 0.02, 0.27, 24), '#5a4030', x, 0.235, z);
    b.geometry(tube(0.05, 0.6, 0.035, 10), OAK_DARK, x, 0.52, z);
    const crown = [
      [0, 1.02, 0, 0.3],
      [0.2, 0.88, 0.08, 0.22],
      [-0.2, 0.9, 0.05, 0.22],
      [0.04, 0.86, -0.2, 0.22],
      [-0.03, 0.84, 0.2, 0.2],
    ] as const;
    crown.forEach(([dx, y, dz, r], k) => {
      b.geometry(new IcosahedronGeometry(r, 1), leaf(k), x + dx, y, z + dz);
    });
  },
  flowers: (b, { x, z, w }) => {
    b.box(w * 0.9, 0.2, 0.28, OAK, x, 0.1, z);
    b.box(w * 0.86, 0.02, 0.24, '#5a4030', x, 0.2, z);
    for (let k = 0; k < 9; k++) {
      const at = x - w * 0.37 + (k / 8) * w * 0.74;
      const [out, tall] = [k % 2 ? 0.05 : -0.05, 0.16 + ((k * 5) % 4) * 0.03];
      b.geometry(tube(0.008, tall, 0.008, 5), LEAF[1], at, 0.2 + tall / 2, z + out);
      const petals = [RED, GOLD, '#f08bd0', WHITE, CORAL][k % 5] ?? RED;
      b.geometry(ball(0.05, 8).scale(1, 0.6, 1), petals, at, 0.21 + tall, z + out);
      b.geometry(ball(0.02, 6), OAK_DARK, at, 0.24 + tall, z + out);
    }
  },
  bonsai: (b, { x, z }) => {
    b.box(0.34, 0.26, 0.34, OAK_DARK, x, 0.13, z);
    b.box(0.3, 0.07, 0.2, BLUE, x, 0.295, z);
    b.geometry(tilt(tube(0.03, 0.2, 0.02, 8), 0, 0.5), OAK_DARK, x + 0.01, 0.41, z);
    b.geometry(tilt(tube(0.02, 0.16, 0.012, 8), 0, -0.7), OAK_DARK, x, 0.53, z);
    b.geometry(ball(0.11).scale(1.3, 0.55, 1), LEAF[1], x + 0.07, 0.61, z);
    b.geometry(ball(0.09).scale(1.3, 0.55, 1), LEAF[2], x - 0.12, 0.5, z + 0.02);
  },
  bamboo: (b, { x, z }) => {
    b.box(0.36, 0.2, 0.36, DARK, x, 0.1, z);
    b.box(0.32, 0.02, 0.32, WHITE, x, 0.205, z);
    for (let k = 0; k < 5; k++) {
      const turn = k * 2.4;
      const [px, pz] = [x + Math.sin(turn) * 0.09, z + Math.cos(turn) * 0.09];
      const tall = 0.62 + (k % 3) * 0.12;
      b.geometry(tube(0.018, tall, 0.016, 8), '#8cbf5a', px, 0.2 + tall / 2, pz);
      for (let j = 1; j < 4; j++) {
        b.geometry(tube(0.022, 0.012, 0.022, 8), '#6b9c42', px, 0.2 + (tall * j) / 4, pz);
        const blade = new ConeGeometry(0.026, 0.2, 4).scale(1, 1, 0.3);
        const side = turn + j * 2;
        b.geometry(
          tilt(blade.translate(0, 0.1, 0), 1.1).rotateY(side),
          leaf(j),
          px,
          0.24 + (tall * j) / 3.6,
          pz,
        );
      }
    }
  },
  neon: (b, { x, z, w }) => {
    for (const k of [-1, 1]) {
      b.box(0.03, 0.95, 0.03, DARK, x + k * w * 0.4, 0.475, z);
      b.box(0.05, 0.02, 0.26, DARK, x + k * w * 0.4, 0.01, z);
    }
    b.box(w * 0.84, 0.5, 0.03, '#231a3a', x, 0.68, z);
    // Las llaves de un bloque de código: se entiende en cualquier idioma.
    const stroke = (dx: number, y: number, h: number, lean: number, color: string) =>
      b.geometry(tilt(new BoxGeometry(0.03, h, 0.02), 0, lean), color, x + dx, y, z + 0.03);
    stroke(-0.24, 0.735, 0.17, -0.7, CYAN);
    stroke(-0.24, 0.625, 0.17, 0.7, CYAN);
    stroke(0.24, 0.735, 0.17, 0.7, CYAN);
    stroke(0.24, 0.625, 0.17, -0.7, CYAN);
    stroke(0, 0.68, 0.32, -0.3, '#ff7ad1');
  },
  lockers: (b, { x, z, w }) => {
    b.box(w * 0.96, 0.95, 0.36, STEEL, x, 0.475, z - 0.04);
    const each = (w * 0.96) / 4;
    for (let k = 0; k < 4; k++) {
      const at = x - w * 0.48 + each * (k + 0.5);
      b.box(each * 0.88, 0.86, 0.02, [BLUE, CORAL, GREEN, GOLD][k] ?? BLUE, at, 0.49, z + 0.145);
      for (const y of [0.78, 0.82, 0.86]) b.box(each * 0.5, 0.012, 0.01, STEEL, at, y, z + 0.157);
      b.box(0.018, 0.07, 0.02, WHITE, at + each * 0.3, 0.5, z + 0.16);
    }
  },
  partition: (b, { x, z, w }) => {
    b.box(w * 0.98, 0.42, 0.05, WHITE, x, 0.23, z);
    b.box(w * 0.98, 0.34, 0.02, '#bfe6f5', x, 0.61, z);
    b.box(w * 0.98, 0.03, 0.06, SILVER, x, 0.79, z);
    for (const k of [-1, 1]) {
      b.box(0.03, 0.78, 0.06, SILVER, x + k * w * 0.48, 0.4, z);
      b.box(0.05, 0.02, 0.28, SILVER, x + k * w * 0.42, 0.01, z);
    }
  },
  dragonfly: (b, { x, z }) => {
    b.geometry(tube(0.17, 0.3, 0.14, 24), WHITE, x, 0.15, z);
    b.geometry(tube(0.012, 0.3, 0.012, 6), GOLD, x, 0.44, z);
    // Mira de lado, que es como se la reconoce.
    b.geometry(tilt(tube(0.028, 0.52, 0.014, 8), 0, 1.35), '#1fa08f', x - 0.1, 0.62, z);
    b.geometry(ball(0.055, 10).scale(1.4, 1, 1), '#1fa08f', x + 0.13, 0.68, z);
    b.geometry(ball(0.055, 10), '#2f6fd6', x + 0.23, 0.7, z);
    for (const k of [-1, 1]) {
      b.geometry(ball(0.026, 8), DARK, x + 0.255, 0.72, z + k * 0.03);
      for (const [at, sweep, long] of [
        [0.15, 0.2, 0.2],
        [0.07, -0.25, 0.17],
      ] as const) {
        const wing = new SphereGeometry(long, 14, 6).scale(0.32, 0.05, 1).translate(0, 0, k * long);
        b.geometry(wing.rotateY(k * sweep).rotateX(-k * 0.35), '#bfeef7', x + at, 0.72, z);
      }
    }
  },
  teddy: (b, { x, z }) => {
    const [fur, light] = ['#8a5a36', '#c99a6b'];
    b.geometry(ball(0.17, 16).scale(1, 1.05, 0.9), fur, x, 0.2, z);
    b.geometry(ball(0.11, 14).scale(1, 1.1, 0.5), light, x, 0.2, z + 0.115);
    b.geometry(ball(0.14, 16), fur, x, 0.46, z + 0.01);
    b.geometry(ball(0.06, 12).scale(1.1, 0.8, 1), light, x, 0.43, z + 0.13);
    b.geometry(ball(0.022, 8), DARK, x, 0.455, z + 0.19);
    for (const k of [-1, 1]) {
      b.geometry(ball(0.05, 10), fur, x + k * 0.105, 0.57, z);
      b.geometry(ball(0.028, 8), light, x + k * 0.105, 0.57, z + 0.035);
      b.geometry(ball(0.015, 8), DARK, x + k * 0.055, 0.5, z + 0.133);
      b.geometry(
        tilt(ball(0.065, 10).scale(1, 1.8, 1), 0.5, k * 0.6),
        fur,
        x + k * 0.18,
        0.25,
        z + 0.05,
      );
      b.geometry(ball(0.075, 10).scale(1, 1, 1.7), fur, x + k * 0.1, 0.075, z + 0.14);
      b.geometry(ball(0.045, 10).scale(1, 1, 0.4), light, x + k * 0.1, 0.085, z + 0.262);
    }
  },
  trophy: (b, { x, z }) => {
    b.box(0.32, 0.5, 0.32, WHITE, x, 0.25, z);
    b.box(0.36, 0.04, 0.36, SILVER, x, 0.52, z);
    b.box(0.13, 0.05, 0.13, DARK, x, 0.565, z);
    b.geometry(tube(0.02, 0.1, 0.02, 8), GOLD, x, 0.63, z);
    b.geometry(tube(0.045, 0.17, 0.1, 18), GOLD, x, 0.76, z);
    for (const k of [-1, 1]) {
      b.geometry(new TorusGeometry(0.045, 0.01, 6, 16), GOLD, x + k * 0.1, 0.78, z);
    }
    b.geometry(new OctahedronGeometry(0.035), WHITE, x, 0.78, z + 0.09);
  },
  globe: (b, { x, z }) => {
    b.geometry(tube(0.15, 0.04, 0.13, 20), OAK_DARK, x, 0.02, z);
    b.geometry(tube(0.02, 0.36, 0.02, 8), OAK_DARK, x, 0.2, z);
    b.geometry(ball(0.19, 20), '#4b9fe0', x, 0.58, z);
    const land = [
      [0.4, 0.5, 0.09],
      [-0.7, 0.2, 0.1],
      [1.7, 0.1, 0.11],
      [2.9, 0.4, 0.09],
      [-2, -0.3, 0.08],
      [0.9, -0.5, 0.07],
    ] as const;
    for (const [turn, up, r] of land) {
      const out = 0.125;
      const [cx, cz] = [Math.sin(turn) * Math.cos(up) * out, Math.cos(turn) * Math.cos(up) * out];
      b.geometry(ball(r, 10), LEAF[2], x + cx, 0.58 + Math.sin(up) * out, z + cz);
    }
    b.geometry(new TorusGeometry(0.225, 0.012, 8, 36).rotateZ(0.4), GOLD, x, 0.58, z);
  },
  clock: (b, { x, z }) => {
    b.box(0.3, 0.1, 0.24, OAK_DARK, x, 0.05, z);
    b.box(0.24, 0.62, 0.18, OAK, x, 0.4, z);
    b.box(0.32, 0.32, 0.22, OAK_DARK, x, 0.85, z);
    b.geometry(new ConeGeometry(0.24, 0.12, 4).rotateY(Math.PI / 4), OAK_DARK, x, 1.07, z);
    b.geometry(tilt(tube(0.12, 0.012, 0.12, 24), Math.PI / 2), WHITE, x, 0.85, z + 0.113);
    b.box(0.012, 0.09, 0.008, DARK, x, 0.89, z + 0.123);
    b.box(0.07, 0.012, 0.008, DARK, x + 0.035, 0.85, z + 0.123);
    b.box(0.15, 0.44, 0.01, '#5a3b22', x, 0.42, z + 0.092);
    b.geometry(tilt(tube(0.04, 0.01, 0.04, 16), Math.PI / 2), GOLD, x + 0.02, 0.3, z + 0.1);
    b.box(0.008, 0.24, 0.008, GOLD, x + 0.01, 0.43, z + 0.1);
  },
  flag: (b, { x, z }) => {
    b.geometry(tube(0.14, 0.04, 0.12, 20), DARK, x, 0.02, z);
    b.geometry(tube(0.014, 1.15, 0.014, 8), SILVER, x - 0.08, 0.6, z);
    b.geometry(ball(0.028, 8), GOLD, x - 0.08, 1.19, z);
    // De un color cualquiera, a propósito: no es la de ningún país.
    for (let k = 0; k < 5; k++) {
      const wave = Math.sin(k * 1.3) * 0.02;
      b.box(0.066, 0.24, 0.014, k % 2 ? PURPLE : '#9d74dc', x - 0.035 + k * 0.064, 1.02, z + wave);
    }
  },
  fountain: (b, { x, z }) => {
    b.geometry(tube(0.44, 0.18, 0.46, 32), WHITE, x, 0.09, z);
    b.geometry(tube(0.4, 0.02, 0.4, 32), '#6cc6ee', x, 0.18, z);
    b.geometry(tube(0.07, 0.34, 0.05, 14), WHITE, x, 0.34, z);
    b.geometry(tube(0.08, 0.07, 0.24, 24), WHITE, x, 0.52, z);
    b.geometry(tube(0.2, 0.012, 0.2, 24), '#6cc6ee', x, 0.555, z);
    b.geometry(new ConeGeometry(0.05, 0.22, 10), '#bfe9fb', x, 0.66, z);
    for (let k = 0; k < 8; k++) {
      const turn = (k / 8) * Math.PI * 2;
      const [px, pz] = [x + Math.sin(turn) * 0.25, z + Math.cos(turn) * 0.25];
      b.geometry(tube(0.008, 0.34, 0.012, 6), '#bfe9fb', px, 0.36, pz);
    }
  },
  sculpture: (b, { x, z }) => {
    b.box(0.32, 0.28, 0.32, DARK, x, 0.14, z);
    b.geometry(new TorusGeometry(0.17, 0.045, 12, 36).rotateY(0.5), CORAL, x, 0.55, z);
    b.geometry(new TorusGeometry(0.12, 0.035, 12, 32).rotateY(-0.8), GOLD, x, 0.55, z);
    b.geometry(new OctahedronGeometry(0.06), CYAN, x, 0.55, z);
  },
} satisfies Partial<Record<FixtureKind, Draw>>;
