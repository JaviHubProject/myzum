import { Box3, Color, Mesh, MeshStandardMaterial, TextureLoader, Vector3 } from 'three';
import type { AnimationClip, Object3D } from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { AgentLook, AgentRole } from '@myzum/shared';
import { peopleOf } from '../core/preset.ts';
import type { PresetDef } from '../core/preset.ts';

/** Personaje de cada rol y, si lo lleva, su accesorio (docs/assets.md, "Huecos reservados"). */
export const LOOKS: Record<AgentRole, { character: string; accessory?: 'glasses' | 'shield' }> = {
  frontend: { character: 'character-female-a' },
  backend: { character: 'character-male-a' },
  data: { character: 'character-female-d' },
  devops: { character: 'character-robot' },
  security: { character: 'character-male-c', accessory: 'shield' },
  observability: { character: 'character-worker', accessory: 'glasses' },
};

/** Personaje de cada aspecto que puede elegir el dueño (ADR 0029). */
export const CHARACTERS: Record<AgentLook, string> = {
  'woman-1': 'character-female-a',
  'woman-2': 'character-female-d',
  'woman-3': 'character-female-b',
  'woman-4': 'character-female-c',
  'woman-5': 'character-female-e',
  'woman-6': 'character-female-f',
  'man-1': 'character-male-a',
  'man-2': 'character-male-c',
  'man-3': 'character-male-b',
  'man-4': 'character-male-d',
  'man-5': 'character-male-e',
  'man-6': 'character-male-f',
  'man-7': 'character-male-g',
  worker: 'character-worker',
  robot: 'character-robot',
  alien: 'character-alien',
  knight: 'character-knight',
  zombie: 'character-zombie',
};

type Dressed = { role: AgentRole; look?: AgentLook | undefined };
/** El personaje lo elige el dueño; el accesorio va con el papel. */
export const characterOf = (a: Dressed): string =>
  a.look ? CHARACTERS[a.look] : LOOKS[a.role].character;

/** Un mueble con los triángulos sueltos: se copian y se funden en la malla de la oficina. */
export interface Model {
  positions: Float32Array;
  normals: Float32Array;
  /** Nombre de material y color de cada tramo de vértices. */
  parts: { material: string; color: Color; start: number; end: number }[];
  center: Vector3;
  size: Vector3;
  /** Altura del punto más bajo. */
  floor: number;
}

export interface Kit {
  furniture: ReadonlyMap<string, Model>;
  characters: ReadonlyMap<string, { scene: Object3D; clips: AnimationClip[] }>;
  accessories: ReadonlyMap<string, Object3D>;
}

/** Lo que hay que descargar para una planta. */
export const kitFor = (base: string, preset: PresetDef): Promise<Kit> =>
  loadKit(
    base,
    peopleOf(preset),
    preset.furniture.map((f) => f.model),
  );

/** Aplana un nodo: geometría en coordenadas del modelo, sin índices ni cuantización. */
export function flatten(node: Object3D): Model {
  node.updateMatrixWorld(true);
  const positions: number[] = [];
  const normals: number[] = [];
  const parts: Model['parts'] = [];
  const box = new Box3();
  const v = new Vector3();
  node.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const material: unknown = Array.isArray(o.material) ? o.material[0] : o.material;
    const start = positions.length / 3;
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(o.matrixWorld);
      box.expandByPoint(v);
      positions.push(v.x, v.y, v.z);
      v.fromBufferAttribute(normal, i).transformDirection(o.matrixWorld);
      normals.push(v.x, v.y, v.z);
    }
    const standard = material instanceof MeshStandardMaterial ? material : null;
    parts.push({
      material: standard?.name ?? '',
      color: standard?.color.clone() ?? new Color('#cccccc'),
      start,
      end: positions.length / 3,
    });
  });
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    parts,
    center: box.getCenter(new Vector3()),
    size: box.getSize(new Vector3()),
    floor: box.min.y,
  };
}

function gltfLoader(base: string): GLTFLoader {
  const loader = new GLTFLoader().setPath(base).setMeshoptDecoder(MeshoptDecoder);
  // GLTFLoader pide las texturas incrustadas con `fetch('blob:…')`, y `connect-src` lo
  // bloquea. Con TextureLoader van por <img>, que `img-src blob:` sí permite (ADR 0010).
  loader.register((parser) => {
    parser.textureLoader = new TextureLoader(parser.options.manager);
    return { name: 'myzum-img-textures' };
  });
  return loader;
}

/**
 * Descarga los modelos de un preset: los muebles de serie y solo los personajes que hacen falta. El resto
 * del catálogo va en otro archivo, que solo se pide si alguna sala lo usa (ADR 0047).
 */
export async function loadKit(
  base: string,
  agents: readonly Dressed[],
  models: readonly string[],
): Promise<Kit> {
  const loader = gltfLoader(base);
  const characterIds = [...new Set(agents.map(characterOf))];
  const accessoryIds = [...new Set(agents.flatMap(({ role }) => LOOKS[role].accessory ?? []))];
  const files = { glasses: 'aid-glasses', shield: 'shield-round' } as const;

  const [furniture, characters, accessories] = await Promise.all([
    loader.loadAsync('furniture.glb'),
    Promise.all(
      characterIds.map(async (id) => {
        const { scene, animations } = await loader.loadAsync(`characters/${id}.glb`);
        return [id, { scene, clips: animations }] as const;
      }),
    ),
    Promise.all(
      accessoryIds.map(async (id) => {
        const { scene } = await loader.loadAsync(`accessories/${files[id]}.glb`);
        return [id, scene] as const;
      }),
    ),
  ]);
  // El cargador cambia los nombres repetidos; el original queda en userData.
  const nameOf = (o: Object3D) => {
    const original: unknown = o.userData['name'];
    return typeof original === 'string' ? original : o.name;
  };
  const pieces = new Map(furniture.scene.children.map((o) => [nameOf(o), flatten(o)]));
  if (models.some((id) => !pieces.has(id))) {
    const more = await loader.loadAsync('catalogue.glb');
    for (const o of more.scene.children) pieces.set(nameOf(o), flatten(o));
  }
  return {
    furniture: pieces,
    characters: new Map(characters),
    accessories: new Map(accessories),
  };
}
