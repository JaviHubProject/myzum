import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial } from 'three';
import { findPath } from '../core/astar.ts';
import type { Cell } from '../core/grid.ts';
import { buildGrid, freeCells } from '../core/preset.ts';
import type { PresetDef } from '../core/preset.ts';
import { CELL } from './office.ts';
import type { RoomState } from './office.ts';

const SPEED = 3.4; // celdas por segundo
const HEIGHT = 0.95;
const COLORS: Record<RoomState, string> = { running: '#ffc53d', ok: '#4ade80', fail: '#ff3650' };

interface Parcel {
  mesh: Mesh<BoxGeometry, MeshStandardMaterial>;
  path: Cell[];
  /** Al llegar a la salida, desaparece. */
  leaving: boolean;
}

/**
 * Los paquetes: cada paso de un cambio que está en marcha es uno que vuela por los pasillos hasta la
 * sala donde pasa (ADR 0048). Si acaba bien, sale por la recepción; si falla, se queda allí en rojo.
 */
export class Parcels {
  readonly group = new Group();
  readonly #preset: PresetDef;
  readonly #grid: ReturnType<typeof buildGrid>;
  readonly #all = new Map<string, Parcel>();

  constructor(preset: PresetDef) {
    this.#preset = preset;
    this.#grid = buildGrid(preset);
  }

  /** Lo que hay ahora en cada sala. `still`: sin vuelo, cada uno ya en su sitio. */
  set(rooms: ReadonlyMap<string, RoomState>, still: boolean): void {
    for (const [id, state] of rooms) {
      const parcel = this.#all.get(id);
      if (state === 'ok') {
        if (parcel && !parcel.leaving) this.#leave(id, parcel, still);
        continue;
      }
      if (parcel && !parcel.leaving) {
        parcel.mesh.material.color.set(COLORS[state]);
        continue;
      }
      this.#drop(id);
      this.#send(id, state, still);
    }
    for (const id of [...this.#all.keys()]) if (!rooms.has(id)) this.#drop(id);
  }

  #middle(id: string): Cell | null {
    const rect = this.#preset.rooms.find((r) => r.id === id)?.rect;
    if (!rect) return null;
    const [ci, cj] = [rect.x + rect.w / 2, rect.z + rect.d / 2];
    const far = (c: Cell) => Math.hypot(c.i + 0.5 - ci, c.j + 0.5 - cj);
    return freeCells(this.#grid, rect).sort((a, b) => far(a) - far(b))[0] ?? null;
  }

  #send(id: string, state: RoomState, still: boolean): void {
    const to = this.#middle(id);
    if (!to) return;
    const path = findPath(this.#grid, this.#preset.entrance, to) ?? [to];
    const material = new MeshStandardMaterial({ color: COLORS[state], roughness: 0.6 });
    const mesh = new Mesh(new BoxGeometry(0.24, 0.24, 0.24), material);
    mesh.castShadow = true;
    const start = still ? to : (path[0] ?? to);
    mesh.position.set((start.i + 0.5) * CELL, HEIGHT, (start.j + 0.5) * CELL);
    this.group.add(mesh);
    this.#all.set(id, { mesh, path: still ? [] : [...path], leaving: false });
  }

  #leave(id: string, parcel: Parcel, still: boolean): void {
    if (still) return this.#drop(id);
    const { position, material } = parcel.mesh;
    material.color.copy(new Color(COLORS.ok));
    const here = { i: Math.floor(position.x / CELL), j: Math.floor(position.z / CELL) };
    parcel.path = findPath(this.#grid, here, this.#preset.entrance) ?? [];
    parcel.leaving = true;
  }

  #drop(id: string): void {
    const mesh = this.#all.get(id)?.mesh;
    if (!mesh) return;
    this.group.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
    this.#all.delete(id);
  }

  step(dt: number, time: number): void {
    for (const [id, parcel] of [...this.#all]) {
      const { mesh, path } = parcel;
      let left = SPEED * dt;
      while (left > 0 && path[0]) {
        const [x, z] = [(path[0].i + 0.5) * CELL, (path[0].j + 0.5) * CELL];
        const [dx, dz] = [x - mesh.position.x, z - mesh.position.z];
        const cells = Math.hypot(dx, dz) / CELL;
        if (cells <= left) {
          mesh.position.set(x, mesh.position.y, z);
          left -= cells;
          path.shift();
        } else {
          mesh.position.x += (dx / cells) * left;
          mesh.position.z += (dz / cells) * left;
          left = 0;
        }
      }
      mesh.position.y = HEIGHT + Math.sin(time * 2.4 + mesh.id) * 0.05;
      mesh.rotation.y += dt * 0.9;
      if (parcel.leaving && !path.length) this.#drop(id);
    }
  }
}
