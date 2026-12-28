import { AnimationMixer, Mesh } from 'three';
import type { AnimationAction, Bone, Object3D } from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { animationFor } from '../core/agent.ts';
import type { Agent } from '../core/agent.ts';
import type { Kit } from './kit.ts';
import { characterOf, LOOKS } from './kit.ts';
import { CELL } from './office.ts';

const SCALE = 0.82;
/** Altura del asiento de `chairDesk`. */
const SEAT = 0.236;

/** Diferencia de ángulo por el camino corto. */
const turn = (from: number, to: number) =>
  ((((to - from + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;

/** El cuerpo de un agente: sigue a la simulación, que es quien decide qué hace. */
export class Actor {
  readonly object: Object3D;
  readonly agent: Agent;
  readonly #mixer: AnimationMixer;
  readonly #actions = new Map<string, AnimationAction>();
  readonly #bones = new Map<string, Bone>();
  #playing = '';
  /** 1 sentado, 0 de pie: suaviza sentarse y levantarse. */
  #seated: number;

  constructor(agent: Agent, kit: Kit) {
    const character = characterOf(agent.def);
    const source = kit.characters.get(character);
    if (!source) throw new Error(`falta el personaje ${character}`);
    this.agent = agent;
    this.object = clone(source.scene);
    this.object.scale.setScalar(SCALE);
    this.object.traverse((o) => {
      if (o instanceof Mesh) {
        o.castShadow = true;
        // La caja del modelo no cuenta la animación: sin esto parpadea al borde de la vista.
        o.frustumCulled = false;
      }
      if ('isBone' in o) this.#bones.set(o.name, o as Bone);
    });
    this.#mixer = new AnimationMixer(this.object);
    for (const clip of source.clips) this.#actions.set(clip.name, this.#mixer.clipAction(clip));
    this.#seated = agent.state === 'resting' ? 1 : 0;
    this.#wear(LOOKS[agent.def.role].accessory, kit);
    this.#place(1);
    this.#play();
    // Cada uno empieza en un punto distinto de su animación: si no, se mueven a coro.
    this.#mixer.update((agent.def.id.length * 0.37) % 2);
    this.#pose(0);
  }

  #wear(accessory: 'glasses' | 'shield' | undefined, kit: Kit): void {
    const model = accessory && kit.accessories.get(accessory)?.clone();
    if (!model) return;
    if (accessory === 'glasses') {
      model.position.set(0, 0.17, 0.2);
      this.#bones.get('head')?.add(model);
    } else {
      model.position.set(0, 0.12, -0.19);
      model.rotation.y = Math.PI;
      model.scale.setScalar(0.8);
      this.#bones.get('torso')?.add(model);
    }
  }

  #place(k: number): void {
    const { agent, object } = this;
    object.position.set(agent.x * CELL, SEAT * this.#seated, agent.z * CELL);
    object.rotation.y += turn(object.rotation.y, agent.heading) * k;
  }

  #play(): void {
    const name = animationFor(this.agent.state, this.agent.mood);
    if (name === this.#playing) return;
    this.#actions.get(this.#playing)?.fadeOut(0.2);
    this.#actions
      .get(name)
      ?.reset()
      .fadeIn(this.#playing ? 0.2 : 0)
      .play();
    this.#playing = name;
  }

  /**
   * La animación `sit` de Kenney es para sentarse en el suelo. Aquí se sube al asiento, se
   * dejan colgar las piernas y se llevan las manos al teclado.
   */
  #pose(time: number): void {
    const k = this.#seated;
    if (k < 0.02) return;
    // Las manos solo teclean en su mesa: descansando, quedan en el regazo.
    const busy = this.agent.state === 'seated';
    const typing = busy ? Math.sin(time * 11 + this.object.id) * 0.08 : 0;
    const reach = busy ? 1.12 : 0.55;
    const to = (name: string, x: number, y: number, z: number) => {
      const r = this.#bones.get(name)?.rotation;
      r?.set(r.x + (x - r.x) * k, r.y + (y - r.y) * k, r.z + (z - r.z) * k);
    };
    to('leg-left', -0.95, 0, 0);
    to('leg-right', -0.95, 0, 0);
    to('arm-left', 0, -reach, -0.3 + typing);
    to('arm-right', 0, reach, 0.3 + typing);
  }

  update(dt: number, time: number): void {
    const target = this.agent.state === 'seated' || this.agent.state === 'resting' ? 1 : 0;
    this.#seated += (target - this.#seated) * Math.min(1, dt * 9);
    this.#place(Math.min(1, dt * 13));
    this.#play();
    this.#mixer.update(dt);
    this.#pose(time);
  }
}
