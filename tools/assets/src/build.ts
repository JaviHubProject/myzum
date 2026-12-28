/**
 * Pipeline de assets (ADR 0009):
 *   zips verificados → solo los modelos que usan los presets → gltf-transform
 *   (dedup, prune, weld, texturas WebP sin pérdida, meshopt) → GLB por preset + manifiesto.
 *
 * Salida (ignorada por git): apps/web/public/assets/kenney/<preset>/
 *   furniture.glb               los muebles de serie; cada uno es un nodo raíz con su id
 *   catalogue.glb               los demás del catálogo: solo se piden si alguien los coloca
 *   characters/<id>.glb         personaje con solo las animaciones del preset
 *   accessories/<id>.glb        accesorios (placeholders de oso y libélula, ADR futuro)
 *   manifest.json               ids, bounding boxes (para centrar el pivote) y SHA-256 de cada archivo
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import type { Node as GltfNode, Scene } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import {
  dedup,
  getBounds,
  mergeDocuments,
  meshopt,
  prune,
  textureCompress,
  unpartition,
  weld,
} from '@gltf-transform/functions';
import { unzipSync } from 'fflate';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { ensurePack } from './lib/fetch-pack.ts';
import { loadLock } from './lib/lock.ts';
import type { Pack } from './lib/lock.ts';
import { CACHE_DIR, LOCK_PATH, OUTPUT_DIR, PRESETS_DIR, VENDOR_DIR } from './lib/paths.ts';
import { loadPresetAssets } from './lib/preset-assets.ts';

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder,
  'meshopt.decoder': MeshoptDecoder,
});

const lock = loadLock(LOCK_PATH);
const packsById = new Map(lock.packs.map((p) => [p.id, p]));
const EXTRACT_DIR = join(CACHE_DIR, 'extract');

/** Extrae del zip SOLO las entradas pedidas. Los nombres los construimos nosotros con ids validados. */
async function extract(pack: Pack, entries: string[]): Promise<void> {
  const { path } = await ensurePack(pack, { vendorDir: VENDOR_DIR, cacheDir: CACHE_DIR });
  const wanted = new Set(entries);
  const files = unzipSync(readFileSync(path), { filter: (f) => wanted.has(f.name) });
  for (const name of entries) {
    const data = files[name];
    if (!data) throw new Error(`${pack.file}: falta ${name}`);
    const out = join(EXTRACT_DIR, pack.id, name);
    if (relative(join(EXTRACT_DIR, pack.id), out).startsWith('..'))
      throw new Error(`ruta insegura ${name}`);
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, data);
  }
}

function packOf(id: string): Pack {
  const pack = packsById.get(id);
  if (!pack) throw new Error(`pack desconocido: ${id}`);
  return pack;
}

const round = (v: number[]) => v.map((n) => Math.round(n * 1e4) / 1e4);

function sceneOf(doc: Document, id: string): Scene {
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  if (!scene) throw new Error(`${id}: sin escena`);
  return scene;
}

/** Caja envolvente: el cliente la usa para centrar el pivote (Kenney lo pone en una esquina). */
function boundsOf(scene: Scene) {
  const { min, max } = getBounds(scene);
  const [x0, y0, z0] = min;
  const [x1, y1, z1] = max;
  return { min: round(min), max: round(max), size: round([x1 - x0, y1 - y0, z1 - z0]) };
}

async function optimize(doc: Document, withTextures: boolean): Promise<void> {
  await doc.transform(
    dedup(),
    prune(),
    weld(),
    // Sin pérdida: el colormap de Kenney es una paleta y la compresión con pérdida movería colores.
    ...(withTextures
      ? [textureCompress({ encoder: sharp, targetFormat: 'webp', lossless: true })]
      : []),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    // Un GLB admite un solo buffer; mergeDocuments deja uno por modelo de origen.
    unpartition(),
  );
}

interface FileRecord {
  path: string;
  bytes: number;
  sha256: string;
}

async function writeGlb(doc: Document, outPath: string, files: FileRecord[], base: string) {
  const glb = await io.writeBinary(doc);
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, glb);
  files.push({
    path: relative(base, outPath).split('\\').join('/'),
    bytes: glb.byteLength,
    sha256: createHash('sha256').update(glb).digest('hex'),
  });
}

await rm(OUTPUT_DIR, { recursive: true, force: true });
await rm(EXTRACT_DIR, { recursive: true, force: true });

for (const preset of loadPresetAssets(PRESETS_DIR)) {
  const outDir = join(OUTPUT_DIR, preset.preset);
  const files: FileRecord[] = [];
  const models: Record<string, ReturnType<typeof boundsOf>> = {};

  // --- Mobiliario: un GLB con los de serie y otro con el resto del catálogo -----------------
  const fPack = packOf(preset.furniture.pack);
  for (const [name, group] of [
    ['furniture', preset.furniture],
    ['catalogue', preset.catalogue],
  ] as const) {
    if (!group?.models.length) continue;
    const pack = packOf(group.pack);
    await extract(
      pack,
      group.models.map((id) => `${pack.modelsDir}${id}.glb`),
    );
    const all = new Document();
    all.createScene(name);
    for (const id of group.models) {
      const src = await io.read(join(EXTRACT_DIR, pack.id, `${pack.modelsDir}${id}.glb`));
      const scene = sceneOf(src, id);
      models[id] = boundsOf(scene);
      // Agrupa los hijos bajo un nodo con el id, para localizarlo por nombre en el cliente.
      const root = src.createNode(id);
      for (const child of scene.listChildren()) root.addChild(child);
      scene.addChild(root);
      mergeDocuments(all, src);
    }
    // mergeDocuments añade una escena por documento: se juntan todas en la primera.
    const [main, ...rest] = all.getRoot().listScenes();
    if (!main) throw new Error(`${preset.preset}: sin muebles`);
    for (const scene of rest) {
      for (const child of scene.listChildren()) main.addChild(child as GltfNode);
      scene.dispose();
    }
    all.getRoot().setDefaultScene(main);
    await optimize(all, false);
    await writeGlb(all, join(outDir, `${name}.glb`), files, outDir);
  }

  // --- Personajes y accesorios: un GLB cada uno ------------------------------------------
  const cPack = packOf(preset.characters.pack);
  const keepAnims = new Set(preset.characters.animations);
  const characterIds = [...preset.characters.models, ...preset.characters.accessories];
  await extract(cPack, [
    ...characterIds.map((id) => `${cPack.modelsDir}${id}.glb`),
    `${cPack.modelsDir}Textures/colormap.png`,
  ]);
  const characters: Record<string, { file: string; animations: string[] }> = {};
  for (const id of characterIds) {
    const isAccessory = preset.characters.accessories.includes(id);
    const doc = await io.read(join(EXTRACT_DIR, cPack.id, `${cPack.modelsDir}${id}.glb`));
    for (const anim of doc.getRoot().listAnimations()) {
      if (!keepAnims.has(anim.getName())) anim.dispose();
    }
    const animations = doc
      .getRoot()
      .listAnimations()
      .map((a) => a.getName());
    if (!isAccessory) {
      const missing = [...keepAnims].filter((a) => !animations.includes(a));
      if (missing.length) throw new Error(`${id}: faltan animaciones ${missing.join(', ')}`);
    }
    models[id] = boundsOf(sceneOf(doc, id));
    await optimize(doc, true);
    const file = `${isAccessory ? 'accessories' : 'characters'}/${id}.glb`;
    await writeGlb(doc, join(outDir, file), files, outDir);
    characters[id] = { file, animations };
  }

  const manifest = {
    $comment: 'Generado por `pnpm assets:build`. No editar a mano.',
    manifestVersion: 1,
    preset: preset.preset,
    packs: [fPack, cPack].map(({ id, version, license, sha256 }) => ({
      id,
      version,
      license,
      sha256,
    })),
    furniture: { file: 'furniture.glb', models: preset.furniture.models },
    characters,
    bounds: models,
    files,
  };
  await writeFile(join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  const total = files.reduce((n, f) => n + f.bytes, 0);
  console.log(`✔ ${preset.preset}: ${files.length} archivos, ${(total / 1024).toFixed(1)} KB`);
  for (const f of files)
    console.log(`    ${f.path.padEnd(40)} ${(f.bytes / 1024).toFixed(1).padStart(7)} KB`);
}

// Licencia de Kenney junto a los modelos (CC0 no lo exige, pero acredita el origen).
for (const pack of lock.packs) {
  const { path } = await ensurePack(pack, { vendorDir: VENDOR_DIR, cacheDir: CACHE_DIR });
  const license = unzipSync(readFileSync(path), { filter: (f) => f.name === 'License.txt' })[
    'License.txt'
  ];
  if (license) await writeFile(join(OUTPUT_DIR, `LICENSE-${pack.id}.txt`), license);
}
