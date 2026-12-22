import {
  DirectionalLight,
  HemisphereLight,
  Mesh,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Material, Object3D } from 'three';
import type { Orbit } from './orbit.ts';
import { Pace } from './pace.ts';

/** Píxeles que se pintan como mucho, aunque la pantalla tenga más. */
const MOST_PIXELS = 4_000_000;
/** Lo aprendido sobre este equipo vale para la siguiente escena. */
let learned = 0;

export interface ScreenPoint {
  x: number;
  y: number;
}

/** Parte de la vista que tapan los paneles, en píxeles. El encuadre se centra en el resto. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Libera la geometría, los materiales y las texturas de un trozo de escena. */
export function disposeTree(root: Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.geometry.dispose();
    const materials: Material[] = Array.isArray(node.material) ? node.material : [node.material];
    for (const m of materials) {
      for (const value of Object.values(m)) if (value instanceof Texture) value.dispose();
      m.dispose();
    }
  });
}

/** Lienzo, luz, cámara y bucle de dibujo. Lo que se pinta lo pone quien lo usa. */
export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(10, 1, 1, 400);
  readonly sun = new DirectionalLight('#fff1dc', 2.5);
  readonly #sky = new HemisphereLight('#fff6ec', '#7a6a8c', 1.75);
  readonly orbit: Orbit;
  /** Hay que volver a dibujar aunque la cámara esté quieta. */
  dirty = true;
  /** Lo que ocurre en cada fotograma, antes de dibujar. */
  onStep: (dt: number) => void = () => undefined;
  /** Con la cámara ya colocada y antes de dibujar. */
  onAim: () => void = () => undefined;
  onFrame: () => void = () => undefined;
  readonly #calm: boolean;
  #size = { w: 1, h: 1 };
  #insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  /** Desplazamiento del centro, que también se mueve con suavidad. */
  #shift = { x: 0, y: 0, ready: false };
  #frame = 0;
  #before = 0;
  readonly #pace = new Pace(learned);
  /** El fotograma anterior también se dibujó: solo entonces se puede medir. */
  #running = false;

  constructor(orbit: Orbit, calm: boolean) {
    this.orbit = orbit;
    this.#calm = calm;
    this.renderer = new WebGLRenderer({
      antialias: true,
      alpha: true,
      // En portátiles con dos gráficas, la buena.
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    // Casi nada se mueve: las sombras se calculan cuando cambia algo que las proyecta.
    this.renderer.shadowMap.autoUpdate = false;
    this.sun.castShadow = this.#pace.level.shadows;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.#sky, this.sun, this.sun.target);
    this.light(0, 0, 0, 8.5);
  }

  /** Color y fuerza del sol, y luz de relleno. */
  daylight({ sun, power, fill }: { sun: string; power: number; fill: number }): void {
    this.sun.color.set(sun);
    this.sun.intensity = power;
    this.#sky.intensity = fill;
    this.dirty = true;
  }

  /** El sol cubre un cuadrado de lado `2 · reach`: cuanto menor, más nítidas las sombras. */
  light(x: number, y: number, z: number, reach: number): void {
    const far = reach * 6;
    this.sun.target.position.set(x, y, z);
    this.sun.position.set(x - reach * 1.06, y + reach * 2, z + reach * 1.18);
    const area = { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far };
    Object.assign(this.sun.shadow.camera, area);
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.0035 * reach;
    this.shade();
    this.dirty = true;
  }

  /** Recalcula las sombras en el próximo dibujo. */
  shade(): void {
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Ajusta la resolución al tamaño, al equipo y a la pantalla. */
  #fit(): void {
    const { w, h } = this.#size;
    const sharp = Math.min(devicePixelRatio, 2, Math.sqrt(MOST_PIXELS / (w * h)));
    this.renderer.setPixelRatio(sharp * this.#pace.level.scale);
    this.renderer.setSize(w, h, false);
    this.dirty = true;
  }

  resize(w: number, h: number, insets: Partial<Insets> = {}): void {
    this.#size = { w: Math.max(1, w), h: Math.max(1, h) };
    this.#insets = { top: 0, right: 0, bottom: 0, left: 0, ...insets };
    this.#fit();
  }

  /** Coloca la cámara según la pose actual. Devuelve la distancia al objetivo. */
  aim(dt: number): void {
    const { w, h } = this.#size;
    const i = this.#insets;
    const free = { w: Math.max(80, w - i.left - i.right), h: Math.max(80, h - i.top - i.bottom) };
    const { azimuth, elevation, span, x, y, z, fov } = this.orbit.now;
    // Cabe `span` a lo ancho y algo menos a lo alto: la escena es más ancha que alta.
    const height = Math.max((span * h) / free.w, (span * 0.68 * h) / free.h);
    const distance = height / 2 / Math.tan((fov * Math.PI) / 360);
    const flat = Math.cos(elevation) * distance;
    const { camera } = this;
    camera.position.set(
      x + Math.sin(azimuth) * flat,
      y + Math.sin(elevation) * distance,
      z + Math.cos(azimuth) * flat,
    );
    camera.fov = fov;
    camera.aspect = w / h;
    const depth = Math.max(40, span * 2.4);
    camera.near = Math.max(0.5, distance - depth);
    camera.far = distance + depth * 1.6;
    const goal = { x: (i.right - i.left) / 2, y: (i.bottom - i.top) / 2 };
    const s = this.#shift;
    const k = s.ready && !this.#calm ? 1 - Math.exp(-dt * 4) : 1;
    s.x += (goal.x - s.x) * k;
    s.y += (goal.y - s.y) * k;
    s.ready = true;
    if (Math.hypot(goal.x - s.x, goal.y - s.y) > 0.5) this.dirty = true;
    camera.setViewOffset(w, h, s.x, s.y, w, h);
    camera.lookAt(x, y, z);
    camera.updateMatrixWorld();
  }

  readonly #probe = new Vector3();
  toScreen(x: number, y: number, z: number): ScreenPoint {
    this.#probe.set(x, y, z).project(this.camera);
    const { w, h } = this.#size;
    return { x: ((this.#probe.x + 1) / 2) * w, y: ((1 - this.#probe.y) / 2) * h };
  }

  start(): void {
    cancelAnimationFrame(this.#frame);
    this.#before = performance.now();
    const loop = (now: number) => {
      this.#frame = requestAnimationFrame(loop);
      const took = now - this.#before;
      const dt = Math.min(0.05, took / 1000);
      this.#before = now;
      this.onStep(dt);
      if (this.orbit.tick(dt, this.#calm)) this.dirty = true;
      const measurable = this.#running && this.dirty;
      this.#running = this.dirty;
      if (!this.dirty) return;
      this.dirty = false;
      if (measurable && this.#pace.frame(took)) {
        learned = this.#pace.index;
        this.sun.castShadow = this.#pace.level.shadows;
        this.shade();
        this.#fit();
        this.dirty = false;
      }
      this.aim(dt);
      this.onAim();
      this.renderer.render(this.scene, this.camera);
      this.onFrame();
    };
    this.#frame = requestAnimationFrame(loop);
  }

  dispose(): void {
    cancelAnimationFrame(this.#frame);
    disposeTree(this.scene);
    this.sun.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
