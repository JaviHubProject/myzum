import {
  BoxGeometry,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  Vector3,
} from 'three';
import type { Material } from 'three';
import type { Model } from './kit.ts';

/** Colores propios sobre los de Kenney: madera más clara, metal más cálido, sin turquesas. */
const PALETTE: Record<string, string> = {
  wood: '#e2b183',
  woodDark: '#a8754c',
  metal: '#dfe3ea',
  metalLight: '#f4f6f9',
  metalMedium: '#8f97a8',
  metalDark: '#3a4152',
  carpetWhite: '#f4efe8',
  plant: '#4fae72',
  lamp: '#ffe9a8',
  glass: '#a9dcf2',
  fur: '#a5754a',
  _defaultMat: '#f3ece4',
};

export interface Placement {
  x: number;
  z: number;
  y?: number;
  /** Radianes sobre el eje vertical. */
  rot?: number;
  scale?: number;
  tint?: Record<string, string>;
}

/**
 * Funde muebles y cajas en una sola geometría con color por vértice: la oficina entera, que
 * son decenas de muebles, se dibuja con una llamada.
 */
export class Builder {
  readonly #positions: number[] = [];
  readonly #normals: number[] = [];
  readonly #colors: number[] = [];
  readonly #carpet: Color;
  #frame: { x: number; z: number; cos: number; sin: number } | null = null;

  constructor(carpet: string) {
    this.#carpet = new Color(carpet);
  }

  get vertices(): number {
    return this.#positions.length / 3;
  }

  #color(material: string, own: Color, tint: Record<string, string>): Color {
    const named = tint[material] ?? PALETTE[material];
    if (named) return new Color(named);
    if (material === 'carpet') return this.#carpet;
    if (material === 'carpetDarker') return this.#carpet.clone().multiplyScalar(0.72);
    return own;
  }

  /** Lo que se dibuje dentro va respecto a ese punto y con ese giro. */
  within(x: number, z: number, rot: number, draw: () => void): void {
    this.#frame = { x, z, cos: Math.cos(rot), sin: Math.sin(rot) };
    draw();
    this.#frame = null;
  }

  #push(position: Vector3, normal: Vector3, color: Color): void {
    const f = this.#frame ?? { x: 0, z: 0, cos: 1, sin: 0 };
    const spin = (v: Vector3) =>
      [v.x * f.cos + v.z * f.sin, v.y, v.z * f.cos - v.x * f.sin] as const;
    const [px, py, pz] = spin(position);
    this.#positions.push(px + f.x, py, pz + f.z);
    this.#normals.push(...spin(normal));
    this.#colors.push(color.r, color.g, color.b);
  }

  /** Coloca un modelo por el centro de su base (Kenney pone el origen en una esquina). */
  put(model: Model, { x, z, y = 0, rot = 0, scale = 1, tint = {} }: Placement): void {
    const place = new Matrix4()
      .makeRotationY(rot)
      .scale(new Vector3(scale, scale, scale))
      .setPosition(x, y, z);
    const turn = new Matrix4().makeRotationY(rot);
    const [p, n] = [new Vector3(), new Vector3()];
    for (const part of model.parts) {
      const color = this.#color(part.material, part.color, tint);
      for (let i = part.start; i < part.end; i++) {
        p.fromArray(model.positions, i * 3);
        p.set(p.x - model.center.x, p.y - model.floor, p.z - model.center.z).applyMatrix4(place);
        n.fromArray(model.normals, i * 3).applyMatrix4(turn);
        this.#push(p, n, color);
      }
    }
  }

  geometry(source: BufferGeometry, color: string, x: number, y: number, z: number, rot = 0): void {
    const g = source.index ? source.toNonIndexed() : source.clone();
    g.applyMatrix4(new Matrix4().makeRotationY(rot).setPosition(x, y, z));
    const [p, n, c] = [new Vector3(), new Vector3(), new Color(color)];
    const position = g.getAttribute('position');
    const normal = g.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      this.#push(p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i), c);
    }
    g.dispose();
    source.dispose();
  }

  box(w: number, h: number, d: number, color: string, x: number, y: number, z: number): void {
    this.geometry(new BoxGeometry(w, h, d), color, x, y, z);
  }

  mesh(material: Material): Mesh {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.#positions, 3));
    g.setAttribute('normal', new Float32BufferAttribute(this.#normals, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.#colors, 3));
    const mesh = new Mesh(g, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}
