import { findPath, simplifyPath } from './astar.ts';
import type { Cell, Grid } from './grid.ts';
import { freeCells, roomOfKind } from './preset.ts';
import type { AgentDef, PresetDef, Quarter, SeatDef } from './preset.ts';
import type { Rng } from './rng.ts';

/** Estados de la máquina de estados del agente. */
export type AgentState = 'seated' | 'walking' | 'running' | 'interacting' | 'emote' | 'idle';

/** Animación de Mini Characters para cada estado. */
export function animationFor(state: AgentState, mood: 'yes' | 'no' = 'yes'): string {
  switch (state) {
    case 'seated':
      return 'sit';
    case 'walking':
      return 'walk';
    case 'running':
      return 'sprint';
    case 'interacting':
      return 'interact-right';
    case 'emote':
      return mood === 'yes' ? 'emote-yes' : 'emote-no';
    case 'idle':
      return 'idle';
  }
}

/** Qué hace el agente al llegar a su destino. */
export type Activity =
  | { kind: 'sit' }
  | { kind: 'interact'; seconds: number }
  | { kind: 'emote'; mood: 'yes' | 'no'; seconds: number }
  | { kind: 'idle'; seconds: number };

/** Una tarea: ir a una celda (o quedarse donde está) y hacer una actividad. */
export interface Task {
  /** Sin destino: la actividad se hace en el sitio. */
  target?: Cell;
  run?: boolean;
  activity: Activity;
}

/** Prioridades: una reacción a un evento interrumpe la rutina; una alarma, todo lo demás. */
export const PRIORITY = { routine: 0, event: 1, urgent: 2 } as const;

export const WALK_SPEED = 1.6; // celdas por segundo
/** Media (s) del tiempo sentado antes de levantarse para una rutina. */
export const MEAN_BREAK_SECONDS = 40;
export const RUN_SPEED = 3.2;

export interface Agent {
  readonly def: AgentDef;
  readonly seat: SeatDef;
  /** Posición continua en celdas (el centro de la celda i es i + 0.5). */
  x: number;
  z: number;
  /** Orientación en radianes sobre el eje y (0 = mirando a +z). */
  heading: number;
  state: AgentState;
  mood: 'yes' | 'no';
  /** Waypoints que quedan por recorrer. */
  path: Cell[];
  /** Tareas pendientes, en orden. */
  plan: Task[];
  current: Task | null;
  priority: number;
  /** Segundos que quedan de la actividad actual o de espera sentado. */
  timer: number;
}

export interface World {
  grid: Grid;
  preset: PresetDef;
  rng: Rng;
}

const centre = (c: Cell) => ({ x: c.i + 0.5, z: c.j + 0.5 });
const cellOf = (a: { x: number; z: number }): Cell => ({ i: Math.floor(a.x), j: Math.floor(a.z) });
const quarterToHeading = (q: Quarter) => (q * Math.PI) / 2;

export function createAgent(def: AgentDef, preset: PresetDef, world: World): Agent {
  const seat = preset.seats.find((s) => s.id === def.seat);
  if (!seat) throw new Error(`agente ${def.id}: asiento inexistente ${def.seat}`);
  const { x, z } = centre(seat.at);
  return {
    def,
    seat,
    x,
    z,
    heading: quarterToHeading(seat.facing),
    state: 'seated',
    mood: 'yes',
    path: [],
    plan: [],
    current: null,
    priority: PRIORITY.routine,
    // Escalonar la primera pausa para que no se levanten todos a la vez.
    timer: 5 + world.rng.exp(25),
  };
}

/**
 * Asigna tareas. Si la prioridad es igual o mayor que la actual, interrumpe lo que esté
 * haciendo; si no, se ignora (una rutina no pisa una reacción a un evento).
 */
export function assign(agent: Agent, tasks: Task[], priority: number): boolean {
  if (priority < agent.priority && (agent.current || agent.plan.length)) return false;
  agent.plan = [...tasks];
  agent.current = null;
  agent.path = [];
  agent.priority = priority;
  agent.timer = 0;
  return true;
}

/** Deja lo que hiciera por un evento y vuelve andando a su sitio. La rutina no se toca. */
export function release(agent: Agent): void {
  if (agent.priority === PRIORITY.routine) return;
  agent.plan = [{ target: agent.seat.at, activity: { kind: 'sit' } }];
  agent.current = null;
  agent.path = [];
  agent.priority = PRIORITY.routine;
  agent.timer = 0;
}

/** Tareas de rutina: ir a por café, visitar otra sala o estirar las piernas, y volver. */
export function routine(agent: Agent, world: World): Task[] {
  const { rng, preset, grid } = world;
  const pickOr = <T>(items: readonly T[]): T | undefined =>
    items.length ? rng.pick(items) : undefined;
  const roll = rng.next();
  let first: Task | undefined;
  if (roll < 0.4) {
    const target = pickOr(preset.coffeeSpots);
    if (target) first = { target, activity: { kind: 'interact', seconds: 4 } };
  } else if (roll < 0.8) {
    const room = pickOr(
      preset.rooms.filter((r) => r.id !== agent.seat.room && r.kind !== 'reception'),
    );
    const target = room && pickOr(freeCells(grid, room.rect));
    if (target) first = { target, activity: { kind: 'idle', seconds: 3 + rng.int(0, 4) } };
  } else {
    const kitchen = roomOfKind(preset, 'kitchen');
    const target = kitchen && pickOr(freeCells(grid, kitchen.rect));
    if (target) first = { target, activity: { kind: 'idle', seconds: 3 } };
  }
  // Sin sitio al que ir: se estira en el sitio y sigue trabajando.
  first ??= { activity: { kind: 'idle', seconds: 3 } };
  return [first, { target: agent.seat.at, activity: { kind: 'sit' } }];
}

function startTask(agent: Agent, task: Task, world: World): void {
  agent.current = task;
  if (task.target) {
    const route = findPath(world.grid, cellOf(agent), task.target);
    if (!route) {
      // Destino inalcanzable: se salta la tarea en lugar de atravesar paredes.
      agent.current = null;
      return;
    }
    agent.path = simplifyPath(route).slice(1);
  } else {
    agent.path = [];
  }
  agent.state = agent.path.length ? (task.run ? 'running' : 'walking') : agent.state;
  if (!agent.path.length) arrive(agent, task, world);
}

function arrive(agent: Agent, task: Task, world: World): void {
  const a = task.activity;
  switch (a.kind) {
    case 'sit':
      agent.state = 'seated';
      agent.heading = quarterToHeading(agent.seat.facing);
      agent.x = agent.seat.at.i + 0.5;
      agent.z = agent.seat.at.j + 0.5;
      // De vuelta en su sitio, cualquier evento nuevo le puede levantar.
      if (!agent.plan.length) agent.priority = PRIORITY.routine;
      // Trabaja un rato antes de la siguiente pausa.
      agent.timer = 8 + world.rng.exp(MEAN_BREAK_SECONDS);
      break;
    case 'interact':
      agent.state = 'interacting';
      agent.timer = a.seconds;
      break;
    case 'emote':
      agent.state = 'emote';
      agent.mood = a.mood;
      agent.timer = a.seconds;
      break;
    case 'idle':
      agent.state = 'idle';
      agent.timer = a.seconds;
      break;
  }
}

/** Avanza la simulación del agente `dt` segundos. Puro salvo por mutar el propio agente. */
export function stepAgent(agent: Agent, dt: number, world: World): void {
  // 1. Moverse por los waypoints.
  if (agent.path.length) {
    let budget = dt * (agent.state === 'running' ? RUN_SPEED : WALK_SPEED);
    let next: Cell | undefined;
    while (budget > 0 && (next = agent.path[0])) {
      const wp = centre(next);
      const dx = wp.x - agent.x;
      const dz = wp.z - agent.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-6) agent.heading = Math.atan2(dx, dz);
      if (dist <= budget) {
        agent.x = wp.x;
        agent.z = wp.z;
        agent.path.shift();
        budget -= dist;
      } else {
        agent.x += (dx / dist) * budget;
        agent.z += (dz / dist) * budget;
        budget = 0;
      }
    }
    if (!agent.path.length && agent.current) arrive(agent, agent.current, world);
    return;
  }

  // 2. Consumir el temporizador de la actividad (sentado = esperando la próxima rutina).
  if (agent.timer > 0) {
    agent.timer = Math.max(0, agent.timer - dt);
    if (agent.timer > 0) return;
  }

  // 3. Siguiente tarea del plan, o volver al asiento, o empezar una rutina.
  const next = agent.plan.shift();
  if (next) {
    startTask(agent, next, world);
    return;
  }
  agent.current = null;
  if (agent.state !== 'seated') {
    agent.priority = PRIORITY.routine;
    startTask(agent, { target: agent.seat.at, activity: { kind: 'sit' } }, world);
    return;
  }
  // Sentado y sin nada pendiente tras la espera: toca una pausa.
  agent.priority = PRIORITY.routine;
  agent.plan = routine(agent, world);
  const task = agent.plan.shift();
  if (task) startTask(agent, task, world);
}
