import type { Vector3 } from 'three';
import { createAgent, stepAgent } from '../core/agent.ts';
import type { Agent, World } from '../core/agent.ts';
import type { OfficeLayout } from '../core/layout.ts';
import { buildGrid } from '../core/preset.ts';
import { createRng } from '../core/rng.ts';
import { Actor } from './actor.ts';
import type { Kit } from './kit.ts';
import { buildOffice, CELL } from './office.ts';
import type { OfficeModel } from './office.ts';

export interface Theme {
  accent: string;
  base: string;
}

/** Una oficina viva: la escena, sus agentes y la simulación que los mueve. */
export class LiveOffice {
  readonly model: OfficeModel;
  readonly agents: readonly Agent[];
  readonly #actors: Actor[];
  readonly #world: World;
  readonly #half: { x: number; z: number };
  #time = 0;

  constructor(layout: OfficeLayout, kit: Kit, theme: Theme, seed: number) {
    const { preset } = layout;
    this.model = buildOffice(layout, kit, theme);
    this.#world = { grid: buildGrid(preset), preset, rng: createRng(seed) };
    this.#actors = preset.agents.map((d) => new Actor(createAgent(d, preset, this.#world), kit));
    this.agents = this.#actors.map((a) => a.agent);
    for (const a of this.#actors) this.model.inside.add(a.object);
    this.#half = { x: (preset.size.w * CELL) / 2, z: (preset.size.h * CELL) / 2 };
  }

  step(dt: number): void {
    this.#time += dt;
    for (const a of this.#actors) {
      stepAgent(a.agent, dt, this.#world);
      a.update(dt, this.#time);
    }
    this.model.tick(this.#time);
  }

  face(camera: Vector3, x = 0, z = 0): void {
    this.model.face(camera.x - x, camera.z - z);
  }

  /** Posiciones respecto al centro de la oficina. */
  room(id: string): { x: number; z: number; front: number } | null {
    const rect = this.#world.preset.rooms.find((r) => r.id === id)?.rect;
    if (!rect) return null;
    return {
      x: (rect.x + rect.w / 2) * CELL - this.#half.x,
      z: (rect.z + rect.d / 2) * CELL - this.#half.z,
      front: (rect.z + rect.d - 1) * CELL - this.#half.z,
    };
  }

  agent(id: string): { x: number; y: number; z: number } | null {
    const p = this.#actors.find((a) => a.agent.def.id === id)?.object.position;
    return p ? { x: p.x - this.#half.x, y: p.y, z: p.z - this.#half.z } : null;
  }
}
