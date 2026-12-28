import { findPath, simplifyPath } from './astar.ts';
import type { Cell, Grid } from './grid.ts';
import { freeCells, inRect } from './preset.ts';
import type { AgentDef, PresetDef, Quarter, SeatDef } from './preset.ts';
import type { Rng } from './rng.ts';

/** `seated` es trabajando en su mesa; `resting`, sentado sin nada que hacer. */
export type AgentState =
  'seated' | 'resting' | 'walking' | 'running' | 'interacting' | 'emote' | 'idle';

/** Animación de Mini Characters para cada estado. */
export function animationFor(state: AgentState, mood: 'yes' | 'no' = 'yes'): string {
  switch (state) {
    case 'seated':
    case 'resting':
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
  /** Trabajar en su puesto. */
  | { kind: 'sit'; seconds: number }
  /** Sentarse en un sitio que no es el suyo. */
  | { kind: 'rest'; seat: SeatDef; seconds: number }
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
export const RUN_SPEED = 3.2;

export interface Agent {
  readonly def: AgentDef;
  readonly seat: SeatDef;
  /** Está de visita. */
  readonly guest: boolean;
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
  /** Dónde está o va cada uno: dos no se sientan en la misma silla. */
  claims?: Map<string, string>;
}

const centre = (c: Cell) => ({ x: c.i + 0.5, z: c.j + 0.5 });
const cellOf = (a: { x: number; z: number }): Cell => ({ i: Math.floor(a.x), j: Math.floor(a.z) });
const quarterToHeading = (q: Quarter) => (q * Math.PI) / 2;

export function createAgent(def: AgentDef, preset: PresetDef, world: World): Agent {
  const guest = preset.guests?.includes(def) === true;
  // Una visita no tiene puesto: el suyo es la entrada.
  const seat = guest
    ? { id: `guest-${def.id}`, room: '', at: preset.entrance, facing: 2 as const }
    : preset.seats.find((s) => s.id === def.seat);
  if (!seat) throw new Error(`agente ${def.id}: asiento inexistente ${def.seat}`);
  const agent: Agent = {
    def,
    seat,
    guest,
    ...centre(seat.at),
    heading: quarterToHeading(seat.facing),
    state: 'idle',
    mood: 'yes',
    path: [],
    plan: [],
    current: null,
    priority: PRIORITY.routine,
    timer: 0,
  };
  // Se le encuentra ya descansando, no saliendo de su mesa.
  const task = guest ? null : leisure(agent, world);
  if (task) {
    const at = centre(task.target ?? seat.at);
    [agent.x, agent.z] = [at.x, at.z];
    arrive(agent, task);
  }
  // Que no se levanten todos a la vez.
  agent.timer = world.rng.exp(guest ? 4 : 12);
  return agent;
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

/** Deja lo que hiciera por un evento y queda libre. Si ya lo estaba, no se le toca. */
export function release(agent: Agent): void {
  if (agent.priority === PRIORITY.routine) return;
  agent.plan = [];
  agent.current = null;
  agent.path = [];
  agent.priority = PRIORITY.routine;
  agent.timer = 0;
}

const keyOf = (c: Cell) => `${c.i},${c.j}`;

/**
 * Qué hace quien no tiene trabajo: sentarse en el comedor, ir a por café o pasear por donde quiera.
 * Las visitas, igual, pero sin salir de la recepción.
 */
export function leisure(agent: Agent, world: World): Task {
  const { rng, preset, grid, claims } = world;
  const pickOr = <T>(items: readonly T[]): T | undefined =>
    items.length ? rng.pick(items) : undefined;
  const free = (c: Cell) => (claims?.get(keyOf(c)) ?? agent.def.id) === agent.def.id;
  const home = agent.guest ? preset.rooms.find((r) => inRect(preset.entrance, r.rect)) : undefined;
  const near = (room: string) => !home || room === home.id;
  const roll = rng.next();
  const seat = roll < 0.5 ? pickOr(preset.lounge.filter((s) => near(s.room) && free(s.at))) : null;
  const coffee = roll > 0.85 && !home ? pickOr(preset.coffeeSpots.filter(free)) : null;
  let task: Task;
  if (seat) {
    const seconds = 10 + rng.exp(20);
    task = { target: seat.at, activity: { kind: 'rest', seat, seconds } };
  } else if (coffee) {
    task = { target: coffee, activity: { kind: 'interact', seconds: 4 } };
  } else {
    const room = home ?? pickOr(preset.rooms);
    // De pie, donde no haya una silla.
    const chairs = new Set([...preset.lounge, ...preset.seats].map((s) => keyOf(s.at)));
    const spots = room ? freeCells(grid, room.rect).filter((c) => !chairs.has(keyOf(c))) : [];
    const target = pickOr(spots.filter(free));
    const seconds = 3 + rng.int(0, 6);
    task = { ...(target && { target }), activity: { kind: 'idle', seconds } };
  }
  claim(agent, task.target, world);
  return task;
}

/** Se queda con un sitio y suelta el que tuviera. */
function claim(agent: Agent, target: Cell | undefined, { claims }: World): void {
  if (!claims) return;
  for (const [key, who] of claims) if (who === agent.def.id) claims.delete(key);
  if (target) claims.set(keyOf(target), agent.def.id);
}

function startTask(agent: Agent, task: Task, world: World): void {
  agent.current = task;
  if (task.target) {
    const route = findPath(world.grid, cellOf(agent), task.target);
    if (!route) {
      // Destino inalcanzable: se salta la tarea en lugar de atravesar paredes.
      agent.current = null;
      agent.timer = 1;
      return;
    }
    agent.path = simplifyPath(route).slice(1);
  } else {
    agent.path = [];
  }
  agent.state = agent.path.length ? (task.run ? 'running' : 'walking') : agent.state;
  if (!agent.path.length) arrive(agent, task);
}

function arrive(agent: Agent, task: Task): void {
  const a = task.activity;
  switch (a.kind) {
    case 'sit':
      agent.state = 'seated';
      agent.heading = quarterToHeading(agent.seat.facing);
      agent.x = agent.seat.at.i + 0.5;
      agent.z = agent.seat.at.j + 0.5;
      agent.timer = a.seconds;
      break;
    case 'rest':
      agent.state = 'resting';
      agent.heading = quarterToHeading(a.seat.facing);
      agent.timer = a.seconds;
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
    if (!agent.path.length && agent.current) arrive(agent, agent.current);
    return;
  }

  // 2. Consumir el temporizador de la actividad.
  if (agent.timer > 0) {
    agent.timer = Math.max(0, agent.timer - dt);
    if (agent.timer > 0) return;
  }

  // 3. Siguiente tarea del plan. Sin nada pendiente, tiempo libre: cualquier evento puede llamarle.
  const next = agent.plan.shift();
  if (!next) agent.priority = PRIORITY.routine;
  startTask(agent, next ?? leisure(agent, world), world);
}
