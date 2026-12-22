import type { Agent } from '../core/agent.ts';
import type { OfficeLayout } from '../core/layout.ts';
import type { OfficeSignal } from '../core/reactions.ts';
import type { LiveOffice, Theme } from './room.ts';
import type { Insets, ScreenPoint, Stage } from './stage.ts';

/** Ancho de escena al acercarse a una sala o a un agente. */
export const CLOSE = { room: 6.2, agent: 4.2 } as const;

export interface OfficeOptions {
  layout: OfficeLayout;
  /** Carpeta de los modelos, acabada en `/`. */
  assets: string;
  theme: Theme;
  seed: number;
  /** El visitante pide menos movimiento: nadie pasea y la cámara no se desliza. */
  calm: boolean;
  /** Se llama después de cada fotograma dibujado, para recolocar las etiquetas. */
  onFrame: () => void;
}

export interface OfficeView {
  canvas: HTMLCanvasElement;
  agents: readonly Readonly<Agent>[];
  resize: (width: number, height: number, insets?: Partial<Insets>) => void;
  drag: (dx: number, dy: number) => void;
  zoom: (factor: number) => void;
  /** Acerca la cámara a una sala o sigue a un agente; sin argumentos, vuelve a la vista general. */
  focus: (target?: { room: string } | { agent: string }) => void;
  roomPoint: (id: string) => ScreenPoint | null;
  agentPoint: (id: string) => ScreenPoint | null;
  /** La oficina reacciona. Devuelve el agente que la protagoniza. */
  signal: (signal: OfficeSignal) => string | null;
  /** Todo en reposo. `live` dice si hay actividad que seguir: si no, el filo queda neutro. */
  calm: (live: boolean) => void;
  start: () => void;
  dispose: () => void;
}

/** Los mandos de una oficina, esté sola o en la planta de una torre de la ciudad. */
export function controls(
  stage: Stage,
  office: LiveOffice,
  at: { x: number; y: number; z: number },
  still: boolean,
): Omit<OfficeView, 'start' | 'dispose'> & { follow: () => void } {
  const { orbit } = stage;
  let followed: string | null = null;
  const follow = () => {
    const p = followed === null ? null : office.agent(followed);
    if (p) orbit.focus(at.x + p.x, at.z + p.z);
  };
  return {
    follow,
    signal: (signal) => {
      stage.dirty = true;
      const lead = office.signal(signal);
      if (still) office.settle();
      return lead;
    },
    calm: (live) => {
      stage.dirty = true;
      office.calm(live);
      if (still) office.settle();
    },
    canvas: stage.renderer.domElement,
    agents: office.agents,
    resize: (w, h, insets) => stage.resize(w, h, insets),
    drag: (dx, dy) => orbit.drag(dx, dy),
    zoom: (factor) => orbit.zoom(factor),
    focus: (target) => {
      followed = null;
      if (!target) return orbit.reset();
      if ('agent' in target) {
        followed = target.agent;
        orbit.goal.span = Math.min(orbit.goal.span, CLOSE.agent);
        return follow();
      }
      const room = office.room(target.room);
      if (room) orbit.focus(at.x + room.x, at.z + room.z, CLOSE.room);
    },
    roomPoint: (id) => {
      const r = office.room(id);
      return r && stage.toScreen(at.x + r.x, at.y, at.z + r.front);
    },
    agentPoint: (id) => {
      const p = office.agent(id);
      return p && stage.toScreen(at.x + p.x, at.y + p.y + 0.78, at.z + p.z);
    },
  };
}
