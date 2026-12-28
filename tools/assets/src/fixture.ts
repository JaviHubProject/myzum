/**
 * Modelos de mentira para los tests en navegador: cajas con los mismos nombres, animaciones y
 * extensiones que los de Kenney (meshopt y textura WebP incrustada). Con ellos la CI abre una
 * oficina de verdad con la CSP de producción sin tener los packs, que no se versionan.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import type { Material } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { PRESETS_DIR } from './lib/paths.ts';
import { loadPresetAssets } from './lib/preset-assets.ts';

type Vec3 = [number, number, number];

/** Caja de `size` con el origen en una esquina, como los modelos de Kenney. */
function box(doc: Document, material: Material, size: Vec3) {
  const [positions, normals, uvs]: [number[], number[], number[]] = [[], [], []];
  for (let axis = 0; axis < 3; axis++) {
    for (const side of [0, 1]) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      const corners = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
      ];
      for (const [a = 0, b = 0] of side ? corners : corners.reverse()) {
        const p: Vec3 = [0, 0, 0];
        p[axis] = side * (size[axis] ?? 1);
        p[u] = a * (size[u] ?? 1);
        p[v] = b * (size[v] ?? 1);
        const n: Vec3 = [0, 0, 0];
        n[axis] = side ? 1 : -1;
        positions.push(...p);
        normals.push(...n);
        uvs.push(a, b);
      }
    }
  }
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const accessor = (type: 'VEC2' | 'VEC3', data: number[]) =>
    doc.createAccessor().setType(type).setArray(new Float32Array(data)).setBuffer(buffer);
  const primitive = doc
    .createPrimitive()
    .setAttribute('POSITION', accessor('VEC3', positions))
    .setAttribute('NORMAL', accessor('VEC3', normals))
    .setAttribute('TEXCOORD_0', accessor('VEC2', uvs))
    .setMaterial(material);
  return doc.createMesh().addPrimitive(primitive);
}

/** Escribe en `out` los archivos que pide la oficina de cada preset. */
export async function writeFixtures(out: string): Promise<void> {
  await MeshoptEncoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  const save = async (doc: Document, path: string) => {
    await doc.transform(
      textureCompress({ encoder: sharp, targetFormat: 'webp', lossless: true }),
      meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
    );
    const file = join(out, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, await io.writeBinary(doc));
  };
  const pixels = { width: 4, height: 4, channels: 3, background: '#5b7fe0' } as const;
  const png = await sharp({ create: pixels }).png().toBuffer();

  for (const { preset, furniture, catalogue, characters } of loadPresetAssets(PRESETS_DIR)) {
    for (const [name, models] of [
      ['furniture', furniture.models],
      ['catalogue', catalogue?.models ?? []],
    ] as const) {
      const all = new Document();
      const scene = all.createScene(name);
      const wood = all.createMaterial('wood').setBaseColorFactor([0.9, 0.6, 0.4, 1]);
      for (const id of models) {
        const size: Vec3 = id.startsWith('wall') ? [1, 1.29, 0.05] : [0.4, 0.4, 0.4];
        scene.addChild(all.createNode(id).setMesh(box(all, wood, size)));
      }
      await save(all, `${preset}/${name}.glb`);
    }

    const people = characters.models.map((id) => [id, `characters/${id}`] as const);
    const extras = characters.accessories.map((id) => [id, `accessories/${id}`] as const);
    for (const [id, path] of [...people, ...extras]) {
      const doc = new Document();
      const texture = doc.createTexture('colormap').setImage(png).setMimeType('image/png');
      const skin = doc.createMaterial('colormap').setBaseColorTexture(texture);
      const body = doc.createNode(id).setMesh(box(doc, skin, [0.3, 0.7, 0.2]));
      doc.createScene(id).addChild(body);
      const buffer = doc.getRoot().listBuffers()[0] ?? null;
      for (const name of path.startsWith('characters/') ? characters.animations : []) {
        const input = doc
          .createAccessor()
          .setType('SCALAR')
          .setArray(new Float32Array([0, 1]));
        const output = doc
          .createAccessor()
          .setType('VEC3')
          .setArray(new Float32Array([0, 0, 0, 0, 0.02, 0]));
        const sampler = doc
          .createAnimationSampler()
          .setInput(input.setBuffer(buffer))
          .setOutput(output.setBuffer(buffer));
        const channel = doc
          .createAnimationChannel()
          .setTargetNode(body)
          .setTargetPath('translation')
          .setSampler(sampler);
        doc.createAnimation(name).addSampler(sampler).addChannel(channel);
      }
      await save(doc, `${preset}/${path}.glb`);
    }
  }
}
