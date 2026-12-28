import type { AgentLook, FurnitureKind, TowerShape } from '@myzum/shared';
import {
  AnimationMixer,
  Box3,
  DirectionalLight,
  HemisphereLight,
  NeutralToneMapping,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Object3D } from 'three';
import { layoutDistrict } from '../core/district.ts';
import { CATALOG } from '../core/furniture.ts';
import { showcase } from '../core/layout.ts';
import { City, DAYLIGHT } from './city.ts';
import { CHARACTERS, loadKit } from './kit.ts';
import { buildOffice, CELL } from './office.ts';
import { disposeTree } from './stage.ts';
import { SHAPES } from './towers.ts';

/** Fotos pequeñas para elegir: se hacen una vez y se copian, sin dejar otra escena abierta. */
class Photographer {
  readonly renderer = new WebGLRenderer({ antialias: true, alpha: true });
  readonly scene = new Scene();
  readonly #camera = new PerspectiveCamera(20, 1, 0.1, 2000);
  readonly #size: { w: number; h: number };

  constructor(w: number, h: number) {
    this.#size = { w, h };
    this.renderer.setSize(w, h, false);
    this.renderer.toneMapping = NeutralToneMapping;
    const sun = new DirectionalLight('#fff1dc', 3);
    sun.position.set(-1, 2, 2);
    this.scene.add(new HemisphereLight('#fff6ec', '#7a6a8c', 2.2), sun);
  }

  /** Encuadra `box` desde un lado y algo por encima, y copia lo dibujado. */
  shoot(box: Box3, azimuth: number, elevation: number, margin: number): HTMLCanvasElement {
    const { w, h } = this.#size;
    const [center, size] = [box.getCenter(new Vector3()), box.getSize(new Vector3())];
    const camera = this.#camera;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const wide = Math.hypot(size.x, size.z) * 0.8;
    const height = Math.max(size.y, (wide * h) / w) * margin;
    const distance = height / 2 / Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(
      center.x + Math.sin(azimuth) * Math.cos(elevation) * distance,
      center.y + Math.sin(elevation) * distance,
      center.z + Math.cos(azimuth) * Math.cos(elevation) * distance,
    );
    camera.lookAt(center);
    this.renderer.render(this.scene, camera);
    const copy = document.createElement('canvas');
    [copy.width, copy.height] = [w, h];
    copy.getContext('2d')?.drawImage(this.renderer.domElement, 0, 0);
    return copy;
  }

  dispose(): void {
    disposeTree(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** Lado de la foto de un mueble, en píxeles. */
const SHOT = 168;
export interface PieceShots {
  shoot: (kind: FurnitureKind) => HTMLCanvasElement;
  dispose: () => void;
}

/** Una foto de cada personaje. */
export async function portraits(assets: string): Promise<Map<AgentLook, HTMLCanvasElement>> {
  const looks = Object.keys(CHARACTERS) as AgentLook[];
  const kit = await loadKit(
    assets,
    looks.map((look) => ({ role: 'backend', look })),
    [],
  );
  const camera = new Photographer(160, 160);
  try {
    const shots = new Map<AgentLook, HTMLCanvasElement>();
    for (const look of looks) {
      const model = kit.characters.get(CHARACTERS[look]);
      if (!model) continue;
      const body: Object3D = model.scene;
      const idle = model.clips.find((c) => c.name === 'idle');
      const mixer = new AnimationMixer(body);
      if (idle) mixer.clipAction(idle).play();
      mixer.update(0.4);
      camera.scene.add(body);
      body.updateMatrixWorld(true);
      shots.set(look, camera.shoot(new Box3().setFromObject(body), 0.4, 0.1, 1.12));
      camera.scene.remove(body);
    }
    return shots;
  } finally {
    camera.dispose();
  }
}

/** Fotos de los muebles, según se vayan pidiendo: los modelos se descargan una vez. */
export async function pieceShots(assets: string): Promise<PieceShots> {
  const loaded = await loadKit(
    assets,
    [],
    Object.values(CATALOG).flatMap((f) => f.pieces.flatMap((p) => p.model ?? [])),
  );
  // Sin paredes: solo el mueble y el suelo que pisa.
  const furniture = new Map([...loaded.furniture].filter(([id]) => !id.startsWith('wall')));
  const camera = new Photographer(SHOT, SHOT);
  return {
    shoot: (kind) => {
      const preset = showcase(kind, '#6d5a99');
      const theme = { accent: '#ffd24a', base: '#4a3b70' };
      const { group, inside } = buildOffice({ preset }, { ...loaded, furniture }, theme);
      // La losa y su filo no hacen falta.
      for (const child of group.children) child.visible = child === inside;
      camera.scene.add(group);
      const { w, h } = preset.size;
      const half = { x: ((w - 1) * CELL) / 2, z: ((h - 1) * CELL) / 2 };
      // Entero, también si es más alto que ancho.
      const top = Math.max(0.45, new Box3().setFromObject(group).max.y);
      const box = new Box3(new Vector3(-half.x, 0, -half.z), new Vector3(half.x, top, half.z));
      const shot = camera.shoot(box, 0.55, 0.5, top > 0.8 ? 1.24 : 1.04);
      camera.scene.remove(group);
      disposeTree(group);
      return shot;
    },
    dispose: () => camera.dispose(),
  };
}

/** Una foto de cada forma de torre, con los colores que trae. */
export function towerShots(accent: string): Map<TowerShape, HTMLCanvasElement> {
  const shapes = SHAPES;
  const camera = new Photographer(132, 200);
  try {
    const city = new City(camera.renderer, layoutDistrict(shapes.length), {
      accent,
      looks: shapes.map((shape) => ({ shape })),
      time: 'dusk',
      cv: [],
      onChange: () => undefined,
    });
    camera.renderer.localClippingEnabled = true;
    camera.renderer.toneMappingExposure = DAYLIGHT.dusk.glow + 0.3;
    camera.scene.add(city.group);
    for (const child of city.group.children) child.visible = false;
    const shots = new Map<TowerShape, HTMLCanvasElement>();
    shapes.forEach((shape, i) => {
      const tower = city.towers[i];
      if (!tower) return;
      tower.group.visible = true;
      tower.group.position.set(0, 0, 0);
      tower.group.rotation.y = 0;
      const { half, tip } = tower;
      const box = new Box3(new Vector3(-half, 0, -half), new Vector3(half, tip, half));
      shots.set(shape, camera.shoot(box, 0.6, 0.22, 1.14));
      tower.group.visible = false;
    });
    city.dispose();
    return shots;
  } finally {
    camera.dispose();
  }
}
