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
import type { Material } from 'three';
import { createAgent, stepAgent } from '../core/agent.ts';
import type { Agent, World } from '../core/agent.ts';
import type { OfficeLayout } from '../core/layout.ts';
import { buildGrid } from '../core/preset.ts';
import { createRng } from '../core/rng.ts';
import { Actor } from './actor.ts';
import { loadKit } from './kit.ts';
import { buildOffice, CELL } from './office.ts';
import { HOME, Orbit } from './orbit.ts';

/** Campo de visión estrecho: se ve casi isométrica, sin cambiar de cámara (ADR 0024). */
const FOV = 10;
const WARDS = { room: 6.2, agent: 4.2 } as const;

export interface OfficeOptions {
  layout: OfficeLayout;
  /** Carpeta de los modelos, acabada en `/`. */
  assets: string;
  theme: { accent: string; base: string };
  seed: number;
  /** El visitante pide menos movimiento: nadie pasea y la cámara no se desliza. */
  calm: boolean;
  /** Se llama después de cada fotograma dibujado, para recolocar las etiquetas. */
  onFrame: () => void;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export interface OfficeView {
  canvas: HTMLCanvasElement;
  agents: readonly Readonly<Agent>[];
  resize: (width: number, height: number) => void;
  drag: (dx: number, dy: number) => void;
  zoom: (factor: number) => void;
  /** Acerca la cámara a una sala o sigue a un agente; sin argumentos, vuelve a la vista general. */
  focus: (target?: { room: string } | { agent: string }) => void;
  roomPoint: (id: string) => ScreenPoint | null;
  agentPoint: (id: string) => ScreenPoint | null;
  start: () => void;
  dispose: () => void;
}

/** Monta la oficina de un proyecto. Falla si no hay WebGL o si faltan los modelos. */
export async function openOffice(o: OfficeOptions): Promise<OfficeView> {
  const { preset } = o.layout;
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;

  const kit = await loadKit(
    o.assets,
    preset.agents.map((a) => a.role),
  ).catch((error: unknown) => {
    renderer.dispose();
    throw error;
  });
  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 1, 400);
  const office = buildOffice(o.layout, kit, o.theme);
  scene.add(office.group);

  scene.add(new HemisphereLight('#fff6ec', '#7a6a8c', 1.75));
  const sun = new DirectionalLight('#fff1dc', 2.5);
  sun.position.set(-9, 17, 10);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const area = { left: -8.5, right: 8.5, top: 8.5, bottom: -8.5, near: 1, far: 50 };
  Object.assign(sun.shadow.camera, area);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const world: World = { grid: buildGrid(preset), preset, rng: createRng(o.seed) };
  const actors = preset.agents.map((def) => new Actor(createAgent(def, preset, world), kit));
  const half = { x: (preset.size.w * CELL) / 2, z: (preset.size.h * CELL) / 2 };
  const crowd = office.group.children[0];
  for (const a of actors) crowd?.add(a.object);

  // Se entra desde lejos y desde más arriba: el "zoom" que da nombre a Myzum.
  const orbit = new Orbit(o.calm ? {} : { span: 26, elevation: 1.05, azimuth: HOME.azimuth - 0.7 });
  let size = { w: 1, h: 1 };
  let followed: Actor | null = null;
  let frame = 0;
  let before = 0;
  let time = 0;
  let dirty = true;

  const lookAt = new Vector3();
  function aim(): void {
    const { azimuth, elevation, span, x, z } = orbit.now;
    // En una ventana alta manda el ancho; en una apaisada, el alto.
    const aspect = size.w / size.h;
    const height = span / Math.min(1.55, Math.max(0.62, aspect)) / 1;
    const distance = height / 2 / Math.tan((FOV * Math.PI) / 360);
    const flat = Math.cos(elevation) * distance;
    lookAt.set(x, 0.2, z);
    camera.position.set(
      x + Math.sin(azimuth) * flat,
      0.2 + Math.sin(elevation) * distance,
      z + Math.cos(azimuth) * flat,
    );
    camera.near = Math.max(1, distance - 30);
    camera.far = distance + 30;
    camera.updateProjectionMatrix();
    camera.lookAt(lookAt);
    camera.updateMatrixWorld();
    office.face(camera.position);
  }

  function step(dt: number): void {
    time += dt;
    if (!o.calm) {
      for (const a of actors) {
        stepAgent(a.agent, dt, world);
        a.update(dt, time);
      }
      office.tick(time);
      dirty = true;
    }
    if (followed) {
      orbit.focus(followed.agent.x * CELL - half.x, followed.agent.z * CELL - half.z);
    }
    if (orbit.tick(dt, o.calm)) dirty = true;
  }

  function loop(now: number): void {
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - before) / 1000);
    before = now;
    step(dt);
    if (!dirty) return;
    dirty = false;
    aim();
    renderer.render(scene, camera);
    o.onFrame();
  }

  const probe = new Vector3();
  const toScreen = (x: number, y: number, z: number): ScreenPoint => {
    probe.set(x - half.x, y, z - half.z).project(camera);
    return { x: ((probe.x + 1) / 2) * size.w, y: ((1 - probe.y) / 2) * size.h };
  };

  return {
    canvas: renderer.domElement,
    agents: actors.map((a) => a.agent),
    resize: (w, h) => {
      size = { w: Math.max(1, w), h: Math.max(1, h) };
      renderer.setSize(size.w, size.h, false);
      camera.aspect = size.w / size.h;
      dirty = true;
    },
    drag: (dx, dy) => orbit.drag(dx, dy),
    zoom: (factor) => orbit.zoom(factor),
    focus: (target) => {
      followed = null;
      if (!target) {
        orbit.home();
      } else if ('agent' in target) {
        followed = actors.find((a) => a.agent.def.id === target.agent) ?? null;
        if (followed) orbit.goal.span = Math.min(orbit.goal.span, WARDS.agent);
      } else {
        const rect = preset.rooms.find((r) => r.id === target.room)?.rect;
        if (!rect) return;
        const [x, z] = [(rect.x + rect.w / 2) * CELL, (rect.z + rect.d / 2) * CELL];
        orbit.focus(x - half.x, z - half.z, WARDS.room);
      }
    },
    roomPoint: (id) => {
      const rect = preset.rooms.find((r) => r.id === id)?.rect;
      return rect ? toScreen((rect.x + rect.w / 2) * CELL, 0, (rect.z + rect.d - 1) * CELL) : null;
    },
    agentPoint: (id) => {
      const body = actors.find((a) => a.agent.def.id === id)?.object.position;
      return body ? toScreen(body.x, body.y + 0.78, body.z) : null;
    },
    start: () => {
      cancelAnimationFrame(frame);
      before = performance.now();
      frame = requestAnimationFrame(loop);
    },
    dispose: () => {
      cancelAnimationFrame(frame);
      scene.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        node.geometry.dispose();
        const materials: Material[] = Array.isArray(node.material)
          ? node.material
          : [node.material];
        for (const m of materials) {
          for (const value of Object.values(m)) if (value instanceof Texture) value.dispose();
          m.dispose();
        }
      });
      sun.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
