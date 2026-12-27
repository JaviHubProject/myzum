import { Group, MeshStandardMaterial, Plane, Vector3 } from 'three';
import type { Material, Mesh } from 'three';
import { Builder } from './builder.ts';

/** Lo que mide cada piso de andamio. */
const LEVEL = 4;
const STEEL = '#c9cfdd';
const PLANK = '#d9a066';

/** Una torre en obras: andamios que suben con ella y una grúa que no para. */
export class Site {
  readonly group = new Group();
  readonly #cut = new Plane(new Vector3(0, -1, 0), 0);
  readonly #mast: Mesh;
  readonly #jib = new Group();
  readonly #hook: Mesh;

  constructor(
    tower: { half: number; height: number; group: Group },
    solid: Material,
    accent: string,
  ) {
    const { half, height } = tower;
    const r = half + 0.7;
    const frame = new Builder(accent);
    const sides = [-r, 0, r];
    for (const x of sides) {
      for (const z of sides) {
        if (x || z) frame.box(0.16, height, 0.16, STEEL, x, height / 2, z);
      }
    }
    for (let y = LEVEL; y < height; y += LEVEL) {
      for (const s of [-r, r]) {
        frame.box(r * 2, 0.14, 0.7, PLANK, 0, y, s);
        frame.box(0.7, 0.14, r * 2, PLANK, s, y, 0);
        frame.box(r * 2, 0.1, 0.1, STEEL, 0, y + 1.1, s);
        frame.box(0.1, 0.1, r * 2, STEEL, s, y + 1.1, 0);
      }
    }
    const scaffold = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.7,
      clippingPlanes: [this.#cut],
      clipShadows: true,
    });
    this.group.add(frame.mesh(scaffold));

    // Vallas alrededor del solar.
    const fence = new Builder(accent);
    for (let i = -2; i <= 2; i++) {
      for (const s of [-1, 1]) {
        const color = i % 2 ? '#f4f6f9' : accent;
        fence.box(r * 0.44, 0.8, 0.12, color, i * r * 0.5, 0.6, s * (r + 1.2));
        fence.box(0.12, 0.8, r * 0.44, color, s * (r + 1.2), 0.6, i * r * 0.5);
      }
    }
    this.group.add(fence.mesh(solid));

    // La grúa: un mástil de un metro que se estira, y la pluma encima.
    const mast = new Builder(accent);
    mast.box(0.7, 1, 0.7, accent, 0, 0.5, 0);
    this.#mast = mast.mesh(solid);
    const arm = new Builder(accent);
    arm.box(15, 0.5, 0.5, accent, 4.5, 0, 0);
    arm.box(1.8, 1.3, 1.1, '#5b6378', -3, -0.5, 0);
    arm.box(0.9, 1.2, 0.9, '#f4f6f9', 0.3, -0.7, 0.6);
    arm.box(0.35, 2.6, 0.35, accent, 0, 1.2, 0);
    this.#jib.add(arm.mesh(solid));
    const hook = new Builder(accent);
    hook.box(0.08, 4, 0.08, '#3a4152', 0, -2, 0);
    hook.box(1.8, 0.4, 1, PLANK, 0, -4.1, 0);
    this.#hook = hook.mesh(solid);
    this.#jib.add(this.#hook);
    const crane = new Group().add(this.#mast, this.#jib);
    crane.position.set(r + 1.6, 0, -r - 0.6);
    this.group.add(crane);
    tower.group.add(this.group);
  }

  /** `y`: por dónde va la obra. */
  at(y: number, time: number, seed: number): void {
    this.#cut.constant = y + 3;
    const top = y + 9;
    this.#mast.scale.y = top;
    this.#jib.position.y = top;
    this.#jib.rotation.y = 2.4 + Math.sin(time * 0.5 + seed * 1.7) * 1.3;
    this.#hook.position.set(8 + Math.sin(time * 0.8 + seed) * 2.5, 0, 0);
  }
}
