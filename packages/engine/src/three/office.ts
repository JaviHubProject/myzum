import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from 'three';
import type { OfficeLayout } from '../core/layout.ts';
import type { FixtureKind, FurnitureDef, MachineKind, ProceduralDef } from '../core/preset.ts';
import type { Effect } from '../core/reactions.ts';
import { Builder } from './builder.ts';
import { FIXTURES } from './fixtures.ts';
import type { Kit } from './kit.ts';

/** Lado de una celda de la rejilla, en unidades de la escena. */
export const CELL = 0.5;
/** Grosor del borde de luz de una sala. */
const LINE = 0.07;
const WALL = 0.6; // altura de los tabiques con su cristal
const GREEN = '#4ade80';
/** Luz apagada. */
const OFF = '#20263a';
/** Sin actividad que seguir: ni bien ni mal. */
export const NEUTRAL = '#d8cff0';
const AMBER = '#ffc53d';
const RED = '#ff3650';
/** Modelos que Kenney hizo para una mesa y aquí van en el suelo. */
/** Altura a la que cuelga lo que va en la pared. */
const HUNG = 0.62;
const BIGGER: Record<string, number> = {
  bear: 1.4,
  plantSmall1: 3.2,
  plantSmall2: 3.2,
  plantSmall3: 3.2,
};

/** Lo que está pasando en una sala con un cambio. */
export type RoomState = 'running' | 'ok' | 'fail';

export interface OfficeModel {
  group: Group;
  /** Grupo con el origen en la esquina de la rejilla: aquí van los agentes. */
  inside: Group;
  /** Oculta las paredes que tapan la vista. La cámara, respecto al centro de la oficina. */
  face: (cameraX: number, cameraZ: number) => void;
  /** Avanza parpadeos, cinta y alarma. */
  tick: (time: number, dt: number) => void;
  /** Aplica un efecto de `react()`. */
  apply: (effect: Effect) => void;
  /** Enciende el borde de cada sala según lo que pasa en ella (ADR 0048). */
  mark: (rooms: ReadonlyMap<string, RoomState>) => void;
  /** Si hay actividad que enseñar o el filo queda neutro. */
  live: (value: boolean) => void;
}

/** Baldosas: dos tonos muy próximos, para que el suelo tenga escala sin distraer. */
function tiles(color: string, w: number, d: number): MeshStandardMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const dark = `#${new Color(color).multiplyScalar(0.92).getHexString()}`;
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = k === 0 || k === 3 ? color : dark;
      ctx.fillRect((k % 2) * 32, (k >> 1) * 32, 32, 32);
    }
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(w / 2, d / 2);
  map.anisotropy = 8;
  return new MeshStandardMaterial({ map, roughness: 0.85 });
}

/** Losa con las esquinas redondeadas sobre la que se apoya la oficina. */
export function slab(w: number, d: number, r: number, h: number): ExtrudeGeometry {
  const [x, y] = [-w / 2, -d / 2];
  const s = new Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  const g = new ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 });
  return g.rotateX(Math.PI / 2) as ExtrudeGeometry;
}

/** Centro de una huella, en unidades de la escena y contando el ajuste visual. */
function centerOf(f: Pick<FurnitureDef, 'at' | 'size' | 'offset'>): { x: number; z: number } {
  return {
    x: (f.at.i + f.size.w / 2 + (f.offset?.x ?? 0)) * CELL,
    z: (f.at.j + f.size.d / 2 + (f.offset?.z ?? 0)) * CELL,
  };
}

export function buildOffice(
  { preset }: OfficeLayout,
  kit: Kit,
  theme: { accent: string; base: string },
): OfficeModel {
  const group = new Group();
  const inner = new Group();
  const [W, D] = [preset.size.w * CELL, preset.size.h * CELL];
  inner.position.set(-W / 2, 0, -D / 2);
  group.add(inner);

  const solid = new MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const glass = new MeshStandardMaterial({
    color: '#dff3ff',
    transparent: true,
    opacity: 0.28,
    roughness: 0.1,
    depthWrite: false,
  });
  const b = new Builder(theme.accent);
  const leds: { x: number; y: number; z: number }[] = [];
  const add = (mesh: Mesh, x: number, y: number, z: number) => {
    mesh.position.set(x, y, z);
    inner.add(mesh);
    return mesh;
  };

  // Base y filo de luz.
  const base = new Mesh(
    slab(W + 0.7, D + 0.7, 0.5, 0.34),
    new MeshStandardMaterial({ color: theme.base, roughness: 0.7 }),
  );
  base.position.y = -0.01;
  base.receiveShadow = true;
  const rim = new MeshBasicMaterial({ color: NEUTRAL });
  const strip = new Mesh(slab(W + 0.78, D + 0.78, 0.53, 0.07), rim);
  strip.position.y = -0.17;
  group.add(base, strip);

  // Suelos: uno neutro para los pasos y uno por sala.
  const floor = (color: string, x: number, z: number, w: number, d: number, y: number) => {
    const material = tiles(color, w, d);
    const m = new Mesh(new PlaneGeometry(w * CELL, d * CELL), material);
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    add(m, (x + w / 2) * CELL, y, (z + d / 2) * CELL);
    return material;
  };
  floor('#d9d2c8', 0, 0, preset.size.w, preset.size.h, 0.002);
  /** Suelos que se tiñen de rojo con una alerta. */
  const alarmed: MeshStandardMaterial[] = [];
  for (const r of preset.rooms) {
    const { x, z, w, d } = r.rect;
    const material = floor(r.color, x, z, w, d, 0.006);
    if (r.kind === 'security') {
      material.emissive.set('#c2001f');
      material.emissiveIntensity = 0;
      alarmed.push(material);
    }
  }

  // Borde de luz de cada sala, apagado hasta que pase algo en ella.
  const frames = new Map(
    preset.rooms.map((r) => {
      const { x, z, w, d } = r.rect;
      const light = new MeshBasicMaterial({ color: GREEN });
      const frame = new Group();
      const [wide, deep] = [w * CELL, d * CELL];
      for (const [fw, fd, dx, dz] of [
        [wide, LINE, 0, (LINE - deep) / 2],
        [wide, LINE, 0, (deep - LINE) / 2],
        [LINE, deep, (LINE - wide) / 2, 0],
        [LINE, deep, (wide - LINE) / 2, 0],
      ] as const) {
        const side = new Mesh(new BoxGeometry(fw, 0.03, fd), light);
        side.position.set(dx, 0, dz);
        frame.add(side);
      }
      frame.position.set((x + w / 2) * CELL, 0.02, (z + d / 2) * CELL);
      frame.visible = false;
      inner.add(frame);
      const now: { state: RoomState | null } = { state: null };
      return [r.id, { frame, light, now }] as const;
    }),
  );

  // Muebles. Lo que va encima de otro se apoya en su altura.
  const modelOf = (f: FurnitureDef) => kit.furniture.get(f.model);
  const topAt = (f: FurnitureDef): number => {
    const under = preset.furniture.find(
      (o) =>
        !o.onTop &&
        o.blocks &&
        f.at.i >= o.at.i &&
        f.at.i < o.at.i + o.size.w &&
        f.at.j >= o.at.j &&
        f.at.j < o.at.j + o.size.d,
    );
    return (under && modelOf(under)?.size.y) ?? 0;
  };
  for (const f of preset.furniture) {
    const model = modelOf(f);
    if (!model) throw new Error(`falta el modelo ${f.model}`);
    if (f.onWall) continue;
    const { x, z } = centerOf(f);
    const y = f.onTop ? topAt(f) : f.blocks ? 0 : 0.008;
    // Las alfombras se estiran a su huella; el resto conserva el tamaño de Kenney.
    const fit = Math.min((f.size.w * CELL) / model.size.x, (f.size.d * CELL) / model.size.z);
    const scale = f.model.startsWith('rug') ? fit * 0.94 : f.onTop ? 1 : (BIGGER[f.model] ?? 1);
    b.put(model, { x, z, y, rot: (f.rot * Math.PI) / 2, scale });
    if (f.model === 'computerScreen') {
      const glow = new MeshBasicMaterial({ color: '#cfe0ff' });
      add(new Mesh(new PlaneGeometry(0.35, 0.2), glow), x, y + 0.172, z + 0.02);
    }
  }

  // Objetos hechos por código.
  const lights: MeshBasicMaterial[] = [];
  const lamp = new MeshStandardMaterial({ color: '#b3283c', emissive: RED, emissiveIntensity: 0 });
  let parcel: { box: Mesh; from: number; to: number } | null = null as null | {
    box: Mesh;
    from: number;
    to: number;
  };
  const lamps: Record<MachineKind, (p: ProceduralDef, x: number, z: number) => void> = {
    rack: (p, x, z) => {
      const rot = (p.rot * Math.PI) / 2;
      const [fx, fz] = [Math.sin(rot), Math.cos(rot)];
      b.geometry(new BoxGeometry(0.46, 1.05, 0.42), '#3b4358', x, 0.525, z, rot);
      for (let row = 0; row < 7; row++) {
        const [y, k] = [0.14 + row * 0.12, 0.214];
        b.geometry(new BoxGeometry(0.38, 0.02, 0.01), '#171b28', x + fx * k, y, z + fz * k, rot);
        for (let c = -1; c <= 1; c++) {
          leds.push({
            x: x + fx * 0.216 + fz * c * 0.11,
            y: y + 0.05,
            z: z + fz * 0.216 - fx * c * 0.11,
          });
        }
      }
    },
    belt: (p, x, z) => {
      const w = p.size.w * CELL;
      b.box(w, 0.16, 0.42, '#4b5266', x, 0.08, z);
      b.box(w, 0.02, 0.33, '#20232e', x, 0.17, z);
      for (let k = 0; k < 5; k++) {
        const lx = x - w / 2 + (w / 5) * (k + 0.5);
        b.box(0.03, 0.5, 0.03, '#e9e2d8', lx, 0.25, z + 0.24);
        const light = new MeshBasicMaterial({ color: OFF });
        lights.push(light);
        add(new Mesh(new SphereGeometry(0.06, 14, 10), light), lx, 0.54, z + 0.24);
      }
      const box = new Mesh(
        new BoxGeometry(0.22, 0.2, 0.22),
        new MeshStandardMaterial({ color: '#d9a066', roughness: 0.8 }),
      );
      box.castShadow = true;
      box.visible = false;
      add(box, x, 0.28, z);
      parcel = { box, from: x - w / 2 + 0.12, to: x + w / 2 - 0.12 };
    },
    vault: (p, x, z) => {
      const rot = (p.rot * Math.PI) / 2;
      const [fx, fz] = [Math.sin(rot), Math.cos(rot)];
      b.geometry(new BoxGeometry(0.46, 0.6, 0.44), '#8b95a9', x, 0.3, z, rot);
      const door = new BoxGeometry(0.37, 0.5, 0.03);
      b.geometry(door, '#a9b3c6', x + fx * 0.23, 0.3, z + fz * 0.23, rot);
      const wheel = new TorusGeometry(0.08, 0.02, 8, 18);
      b.geometry(wheel, '#ffcf4a', x + fx * 0.26, 0.32, z + fz * 0.26, rot);
    },
    beacon: (_p, x, z) => {
      b.box(0.05, 0.9, 0.05, '#f1ece4', x, 0.45, z);
      add(new Mesh(new CylinderGeometry(0.11, 0.13, 0.2, 16), lamp), x, 1, z);
    },
  };
  for (const p of preset.procedural) {
    const { x, z } = centerOf(p);
    const { kind } = p;
    if (kind in lamps) lamps[kind as MachineKind](p, x, z);
    else {
      // Se dibuja mirando al frente y se gira entero: su huella ya viene girada.
      const [w, d] = p.rot % 2 ? [p.size.d, p.size.w] : [p.size.w, p.size.d];
      b.within(x, z, (p.rot * Math.PI) / 2, () => {
        FIXTURES[kind as FixtureKind](b, { x: 0, z: 0, w: w * CELL, d: d * CELL });
      });
    }
  }

  // Tabiques: bajos, con cristal encima, interrumpidos en las puertas.
  const isDoor = (i: number, j: number) => preset.doors.some((d) => d.i === i && d.j === j);
  for (const p of preset.partitions) {
    const alongX = p.w > p.d;
    const length = alongX ? p.w : p.d;
    let from = 0;
    for (let k = 0; k <= length; k++) {
      const door = k < length && (alongX ? isDoor(p.x + k, p.z) : isDoor(p.x, p.z + k));
      if (k < length && !door) continue;
      const run = (k - from) * CELL;
      const mid = from + (k - from) / 2;
      from = k + 1;
      if (run <= 0) continue;
      const x = (alongX ? p.x + mid : p.x + 0.5) * CELL;
      const z = (alongX ? p.z + 0.5 : p.z + mid) * CELL;
      b.box(alongX ? run : 0.09, WALL * 0.5, alongX ? 0.09 : run, '#fbf6ee', x, WALL * 0.25, z);
      const pane = new BoxGeometry(alongX ? run : 0.03, WALL * 0.5, alongX ? 0.03 : run);
      add(new Mesh(pane, glass), x, WALL * 0.75, z);
    }
  }
  inner.add(b.mesh(solid));

  // Paredes: cada lado por separado, para poder ocultar las de delante.
  const sides = [
    { n: W, at: (i: number) => [i, -0.03, 0] as const, nx: 0, nz: -1 },
    { n: W, at: (i: number) => [i, D + 0.03, Math.PI] as const, nx: 0, nz: 1 },
    { n: D, at: (i: number) => [-0.03, i, Math.PI / 2] as const, nx: -1, nz: 0 },
    { n: D, at: (i: number) => [W + 0.03, i, -Math.PI / 2] as const, nx: 1, nz: 0 },
  ];
  const tint = { _defaultMat: '#f6efe6', wood: '#e9d9c4', metalDark: '#5a6478' };
  const walls = sides.map(({ n, at, nx, nz }) => {
    const side = new Builder(theme.accent);
    for (let i = 0; i < n; i++) {
      const model = kit.furniture.get(i % 4 === 1 || i % 4 === 2 ? 'wallWindow' : 'wall');
      const [x, z, rot] = at(i + 0.5);
      if (model) side.put(model, { x, z, rot, tint });
    }
    for (const f of preset.furniture) {
      const model = modelOf(f);
      const { i, j } = f.at;
      const here =
        (nx === 1 && i === preset.size.w - 1) ||
        (nx === -1 && i === 0) ||
        (nz === 1 && j === preset.size.h - 1) ||
        (nz === -1 && j === 0);
      if (!f.onWall || !model || !here) continue;
      const scale = BIGGER[f.model] ?? 1;
      const [x, z, rot] = at(((nx ? j : i) + 0.5) * CELL);
      const out = (model.size.z * scale) / 2 + 0.03;
      side.put(model, { x: x - nx * out, z: z - nz * out, y: HUNG, rot, scale });
    }
    const mesh = side.mesh(solid);
    inner.add(mesh);
    return { mesh, nx, nz };
  });

  // Luces de los racks, en una sola llamada de dibujo.
  const led = new InstancedMesh(
    new BoxGeometry(0.05, 0.04, 0.05),
    new MeshBasicMaterial(),
    Math.max(1, leds.length),
  );
  led.count = leds.length;
  const at = new Matrix4();
  const [on, off, busy] = [new Color('#4dffa0'), new Color(OFF), new Color('#ffc94a')];
  leds.forEach((l, i) => {
    led.setMatrixAt(i, at.makeTranslation(l.x, l.y, l.z));
    led.setColorAt(i, on);
  });
  inner.add(led);

  let next = 0;
  let racks: Extract<Effect, { type: 'racks' }>['state'] = 'ok';
  let running = false;
  let alarm = false;
  /** Si hay actividad de la que informar. Sin ella, ni el filo ni la cinta se pintan de verde. */
  let live = false;
  /** Etapa por la que va la cinta: 0 a 5. */
  let stage = 0;
  const [green, amber, red] = [new Color(GREEN), new Color(AMBER), new Color(RED)];
  const neutral = new Color(NEUTRAL);
  return {
    group,
    inside: inner,
    face: (x, z) => {
      for (const w of walls) w.mesh.visible = x * w.nx + z * w.nz < 0;
    },
    mark: (rooms) => {
      for (const [id, f] of frames) {
        f.now.state = rooms.get(id) ?? null;
        f.frame.visible = f.now.state !== null;
        if (f.now.state) f.light.color.copy({ running: amber, ok: green, fail: red }[f.now.state]);
      }
    },
    live: (value) => {
      live = value;
      if (value) return;
      // De golpe y no poco a poco: con "menos movimiento" puede no haber más fotogramas.
      leds.forEach((_, i) => led.setColorAt(i, on));
      if (led.instanceColor) led.instanceColor.needsUpdate = true;
    },
    apply: (effect) => {
      if (effect.type === 'alarm') alarm = effect.on;
      else if (effect.type === 'racks') racks = effect.state;
      else {
        if (effect.running && !running) stage = 0;
        running = effect.running;
      }
    },
    tick: (time, dt) => {
      const pulse = (Math.sin(time * 7) + 1) / 2;
      const broken = racks === 'fail';
      for (const { now, light } of frames.values()) {
        const { state } = now;
        if (state && state !== 'ok') {
          light.color.copy(state === 'fail' ? red : amber).multiplyScalar(0.55 + 0.45 * pulse);
        }
      }
      if (running) stage = Math.min(4.6, stage + dt * 0.75);
      else if (!broken) stage = 5;
      lights.forEach((light, k) => {
        // Cada cinta tiene cinco luces, y todas van a la vez.
        const i = k % 5;
        if (!live) light.color.copy(off);
        else if (stage > i + 1) light.color.copy(green);
        else if (stage <= i) light.color.copy(off);
        else light.color.copy(broken ? red : amber).multiplyScalar(broken ? 1 : 0.5 + pulse / 2);
      });
      if (parcel) {
        parcel.box.visible = running || broken;
        const goal = parcel.from + ((parcel.to - parcel.from) * Math.min(5, stage + 0.4)) / 5;
        parcel.box.position.x = goal;
      }
      rim.color.copy(alarm || broken ? red : running ? amber : live ? green : neutral);
      if (alarm || broken) rim.color.multiplyScalar(0.55 + 0.45 * pulse);
      lamp.emissiveIntensity = alarm ? 1 + 3 * pulse : 0;
      for (const m of alarmed) m.emissiveIntensity = alarm ? 0.15 + 0.45 * pulse : 0;
      if (time < next || !led.instanceColor) return;
      next = time + 0.18;
      leds.forEach((_, i) => {
        const r = Math.random();
        if (r > 0.3) return;
        const hot = broken ? r < 0.2 : racks === 'busy' ? r < 0.12 : r < 0.02;
        led.setColorAt(i, hot ? (broken ? red : busy) : r > 0.25 ? off : on);
      });
      led.instanceColor.needsUpdate = true;
    },
  };
}
