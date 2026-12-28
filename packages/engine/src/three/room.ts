import type { Vector3 } from 'three';
import { assign, createAgent, PRIORITY, release, stepAgent } from '../core/agent.ts';
import type { Agent, Task, World } from '../core/agent.ts';
import type { OfficeLayout } from '../core/layout.ts';
import { buildGrid, peopleOf } from '../core/preset.ts';
import { react } from '../core/reactions.ts';
import type { OfficeSignal } from '../core/signal.ts';
import { createRng } from '../core/rng.ts';
import { Actor } from './actor.ts';
import type { Kit } from './kit.ts';
import { buildOffice, CELL } from './office.ts';
import type { OfficeModel, RoomState } from './office.ts';
import { Parcels } from './parcels.ts';

export interface Theme {
  accent: string;
  base: string;
}

/** Lo que mide de lado la azotea donde se monta una oficina, en celdas. */
const DECK_SIDE = 20;

const work = (agent: Agent): Task => ({
  target: agent.seat.at,
  activity: { kind: 'sit', seconds: 600 },
});

/** Una oficina viva: la escena, sus agentes y la simulación que los mueve. */
export class LiveOffice {
  readonly model: OfficeModel;
  readonly agents: readonly Agent[];
  readonly #actors: Actor[];
  readonly #world: World;
  readonly #half: { x: number; z: number };
  /** Una planta grande se encoge hasta caber, y una pequeña crece un poco. */
  readonly #scale: number;
  /** Quien representa a un agente de IA que está trabajando ahora (ADR 0045). */
  readonly #hired = new Set<string>();
  readonly #parcels: Parcels;
  #time = 0;

  constructor(layout: OfficeLayout, kit: Kit, theme: Theme, seed: number) {
    const { preset } = layout;
    this.model = buildOffice(layout, kit, theme);
    this.#world = { grid: buildGrid(preset), preset, rng: createRng(seed), claims: new Map() };
    this.#actors = peopleOf(preset).map((d) => new Actor(createAgent(d, preset, this.#world), kit));
    this.agents = this.#actors.map((a) => a.agent);
    for (const a of this.#actors) this.model.inside.add(a.object);
    this.#parcels = new Parcels(preset);
    this.model.inside.add(this.#parcels.group);
    this.#half = { x: (preset.size.w * CELL) / 2, z: (preset.size.h * CELL) / 2 };
    this.#scale = Math.min(1.35, DECK_SIDE / Math.max(preset.size.w, preset.size.h));
    this.model.group.scale.setScalar(this.#scale);
  }

  /** Reacciona a una señal. Devuelve quién la protagoniza, para ponerle el bocadillo. */
  signal(signal: OfficeSignal): string | null {
    const { orders, effects } = react(signal, this.#world.preset);
    this.model.live(true);
    for (const effect of effects) this.model.apply(effect);
    let lead: string | null = null;
    for (const order of orders) {
      // A quien está con un encargo de verdad no se le interrumpe.
      if (this.#hired.has(order.agentId)) continue;
      const agent = this.agents.find((a) => a.def.id === order.agentId);
      if (agent && assign(agent, order.tasks, order.priority)) lead ??= agent.def.id;
    }
    return lead ?? orders[0]?.agentId ?? this.agents[0]?.def.id ?? null;
  }

  /** Por dónde va cada cambio (ADR 0048): qué pasa en cada sala. */
  flow(rooms: ReadonlyMap<string, RoomState>, still: boolean): void {
    this.model.mark(rooms);
    this.#parcels.set(rooms, still);
  }

  /** Vuelve al reposo: sin alarmas, sin builds en marcha y cada uno a su sitio. */
  calm(live: boolean): void {
    this.#hired.clear();
    this.flow(new Map(), true);
    for (const agent of this.agents) release(agent);
    this.model.live(live);
    this.model.apply({ type: 'alarm', on: false });
    this.model.apply({ type: 'belt', running: false });
    this.model.apply({ type: 'racks', state: 'ok' });
  }

  /** Un agente de IA de verdad: mientras trabaja está en su mesa, y al acabar queda libre. */
  hire(id: string, busy: boolean, glad: boolean): void {
    const agent = this.agents.find((a) => a.def.id === id);
    if (!agent) return;
    const was = this.#hired.has(id);
    if (busy) {
      this.#hired.add(id);
      if (!was) assign(agent, [work(agent)], PRIORITY.urgent);
    } else if (was) {
      this.#hired.delete(id);
      const mood = { kind: 'emote', mood: glad ? 'yes' : 'no', seconds: 2.5 } as const;
      assign(agent, [{ activity: mood }], PRIORITY.urgent);
    }
  }

  /** Sin animaciones: deja la escena ya en su estado final. */
  settle(): void {
    this.model.tick((this.#time += 1), 10);
  }

  step(dt: number): void {
    this.#time += dt;
    for (const a of this.#actors) {
      stepAgent(a.agent, dt, this.#world);
      const { agent } = a;
      // Su encargo puede durar más que un turno: sigue en la mesa hasta que se diga otra cosa.
      if (agent.priority === PRIORITY.routine && this.#hired.has(agent.def.id)) {
        assign(agent, [work(agent)], PRIORITY.urgent);
      }
      a.update(dt, this.#time);
    }
    this.#parcels.step(dt, this.#time);
    this.model.tick(this.#time, dt);
  }

  /** Esconde las paredes que tapan a quien mira. La oficina puede estar movida y girada. */
  face(camera: Vector3, at = { x: 0, z: 0, turn: 0 }): void {
    const [x, z] = [camera.x - at.x, camera.z - at.z];
    const [cos, sin] = [Math.cos(at.turn), Math.sin(at.turn)];
    this.model.face(x * cos - z * sin, z * cos + x * sin);
  }

  /** Posiciones respecto al centro de la oficina. */
  room(id: string): { x: number; z: number; front: number } | null {
    const rect = this.#world.preset.rooms.find((r) => r.id === id)?.rect;
    if (!rect) return null;
    const k = this.#scale;
    return {
      x: ((rect.x + rect.w / 2) * CELL - this.#half.x) * k,
      z: ((rect.z + rect.d / 2) * CELL - this.#half.z) * k,
      front: ((rect.z + rect.d - 1) * CELL - this.#half.z) * k,
    };
  }

  agent(id: string): { x: number; y: number; z: number } | null {
    const p = this.#actors.find((a) => a.agent.def.id === id)?.object.position;
    const k = this.#scale;
    return p ? { x: (p.x - this.#half.x) * k, y: p.y * k, z: (p.z - this.#half.z) * k } : null;
  }
}
