import {
  AdditiveBlending,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three';
import type { Builder } from './builder.ts';

/** Una cara del holograma: un texto ya traducido, o una página del CV en imagen de esta web. */
export type HoloPage = { title: string; lines: readonly string[] } | { image: string };

/** Alto de la peana; el haz sale de aquí. */
const BASE = 4.6;
const PANEL = { w: 23, h: 27.8, y: 36 } as const;
/** Un A4 es más alto y más estrecho. */
const SHEET = { w: 22.6, h: 32 } as const;
const [W, H] = [608, 736];
/** Páginas que se turnan en el holograma. */
const MAX_PAGES = 4;
const INK = '#eafcff';
const GLOW = '#8ff0ff';

/** Parte un texto en renglones que caben en `width`. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** La página del CV, teñida de la luz del proyector y con su filo. Llega cuando se descarga. */
function sheet(url: string, ready: () => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [1240, Math.round((1240 * SHEET.h) / SHEET.w)];
  const ctx = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const image = new Image();
  image.onload = () => {
    if (!ctx) return;
    const { width, height } = canvas;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    const k = Math.min(width / image.width, height / image.height);
    const [w, h] = [image.width * k, image.height * k];
    ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#c4f5ff';
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = GLOW;
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, width - 14, height - 14);
    texture.needsUpdate = true;
    ready();
  };
  image.src = url;
  return texture;
}

/** Dibuja una página. El texto solo se pinta en el lienzo: nunca llega a ser HTML. */
function paint(page: HoloPage, ready: () => void): CanvasTexture {
  if ('image' in page) return sheet(page.image, ready);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const back = ctx.createLinearGradient(0, 0, 0, H);
    back.addColorStop(0, 'rgba(12, 62, 104, 0.82)');
    back.addColorStop(1, 'rgba(10, 34, 84, 0.62)');
    ctx.fillStyle = back;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = GLOW;
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    // Líneas de barrido, como en un proyector.
    ctx.fillStyle = 'rgba(143, 240, 255, 0.07)';
    for (let y = 18; y < H - 18; y += 8) ctx.fillRect(18, y, W - 36, 3);

    const inside = W - 104;
    let y = 100;
    ctx.fillStyle = INK;
    ctx.font = '700 66px Outfit, system-ui, sans-serif';
    for (const line of wrap(ctx, page.title, inside).slice(0, 3)) {
      ctx.fillText(line, 52, y, inside);
      y += 70;
    }
    ctx.fillStyle = GLOW;
    ctx.fillRect(52, y - 26, 120, 6);
    y += 34;
    ctx.fillStyle = INK;
    ctx.font = '600 38px Outfit, system-ui, sans-serif';
    for (const text of page.lines) {
      const rows = wrap(ctx, text, inside).slice(0, 4);
      if (y + rows.length * 46 > H - 40) break;
      for (const row of rows) {
        ctx.fillText(row, 52, y, inside);
        y += 46;
      }
      y += 18;
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  return texture;
}

/** Degradado del haz: fuerte abajo y nada arriba. */
function fade(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(0, 0, 0, 0)');
    g.addColorStop(1, 'rgba(255, 255, 255, 1)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 128);
  }
  return new CanvasTexture(canvas);
}

/**
 * Una sola hoja que gira sobre su eje. Se ve siempre del derecho: al ponerse de canto cambia de lado
 * y pasa a la página siguiente. `angle` es lo girado y `view`, desde dónde se mira.
 */
export function sheetTurn(angle: number, view: number, pages: number) {
  const half = Math.round((angle - view) / Math.PI);
  return { rotation: angle - half * Math.PI, page: ((half % pages) + pages) % pages };
}

/** El proyector del centro: un haz hacia arriba con el CV girando dentro. */
export class Projector {
  readonly group = new Group();
  readonly #sheet: Mesh<PlaneGeometry, MeshBasicMaterial>;
  readonly #textures: CanvasTexture[];
  #angle = 0;
  readonly #see: { material: MeshBasicMaterial; opacity: number }[] = [];

  /** Zona que cuenta como tocar el proyector. */
  readonly touch: { radius: number; top: number };

  /**
   * `size` crece con la ciudad, para que las torres de fuera no lo tapen. `ready` avisa de que ha
   * llegado una página y hay que volver a dibujar.
   */
  constructor(pages: readonly HoloPage[], size: number, ready: () => void) {
    this.group.scale.setScalar(size);
    this.touch = { radius: PANEL.w * 0.62 * size, top: (PANEL.y + PANEL.h / 2) * size };
    const beam = (top: number, bottom: number, height: number, opacity: number) => {
      const material = new MeshBasicMaterial({
        color: '#6fe6ff',
        map: fade(),
        transparent: true,
        opacity,
        blending: AdditiveBlending,
        side: DoubleSide,
        depthWrite: false,
        fog: false,
      });
      const cone = new CylinderGeometry(top, bottom, height, 40, 1, true);
      const mesh = new Mesh(cone, material);
      mesh.position.y = BASE + height / 2;
      this.#see.push({ material, opacity });
      this.group.add(mesh);
    };
    beam(15, 1.7, PANEL.y + PANEL.h * 0.45, 0.34);
    beam(4, 1, PANEL.y - 6, 0.5);

    this.#textures = pages.slice(0, MAX_PAGES).map((p) => paint(p, ready));
    const face = pages.some((p) => 'image' in p) ? SHEET : PANEL;
    const material = new MeshBasicMaterial({
      map: this.#textures[0] ?? null,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    this.#sheet = new Mesh(new PlaneGeometry(face.w, face.h), material);
    this.#sheet.position.y = PANEL.y;
    this.#sheet.renderOrder = 2;
    this.#see.push({ material, opacity: 1 });
    this.group.add(this.#sheet);
  }

  /** `time` en segundos: una vuelta cada 24. */
  tick(time: number): void {
    this.#angle = time * 0.26;
    this.#sheet.position.y = PANEL.y + Math.sin(time * 0.8) * 0.5;
  }

  /** `view`: desde qué lado se mira. Quieta (`calm`), la hoja está siempre de frente. */
  face(view: number, calm: boolean): void {
    const { rotation, page } = sheetTurn(calm ? view : this.#angle, view, this.#textures.length);
    this.#sheet.rotation.y = rotation;
    this.#sheet.material.map = this.#textures[page] ?? null;
  }

  /** De 0 (apagado, al abrir una torre) a 1. */
  show(k: number): void {
    this.group.visible = k > 0.01;
    for (const { material, opacity } of this.#see) material.opacity = opacity * k;
  }
}

/** Peana escalonada con columnas, en el centro de la isla. */
export function plinth(b: Builder, accent: string): void {
  const step = (radius: number, height: number, y: number, color: string) =>
    b.geometry(new CylinderGeometry(radius, radius, height, 28), color, 0, y + height / 2, 0);
  step(9.6, 0.5, 0, '#e6def5');
  step(8.4, 0.6, 0.5, '#d3c9ea');
  step(8.45, 0.18, 1.1, accent);
  step(3.6, 1.9, 1.1, '#efe9fb');
  step(3.75, 0.25, 3, accent);
  step(2.6, 1.2, 3.25, '#cfc5e8');
  step(2, 0.2, 4.4, '#dffaff');
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    const [x, z] = [Math.sin(a) * 7, Math.cos(a) * 7];
    b.geometry(new CylinderGeometry(0.42, 0.5, 4.6, 10), '#f6f2ff', x, 3.4, z);
    b.box(1.25, 0.35, 1.25, accent, x, 5.85, z);
  }
}
