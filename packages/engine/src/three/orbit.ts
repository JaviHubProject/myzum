const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export interface Pose {
  /** Giro alrededor de la oficina, en radianes. */
  azimuth: number;
  /** Altura de la mirada: 0 es a ras de suelo; π/2, desde arriba. */
  elevation: number;
  /** Ancho de escena que cabe en la vista. Menos es más cerca. */
  span: number;
  x: number;
  z: number;
}

export const HOME: Readonly<Pose> = {
  azimuth: Math.PI / 4,
  elevation: 0.62,
  span: 15.6,
  x: 0,
  z: 0,
};
const LIMIT = { low: 0.22, high: 1.35, near: 3.2, far: 26 } as const;

/** Cámara en órbita, sin Three: una pose a la que se va llegando con suavidad. */
export class Orbit {
  readonly now: Pose;
  readonly goal: Pose;

  constructor(from: Partial<Pose> = {}) {
    this.goal = { ...HOME };
    this.now = { ...HOME, ...from };
  }

  drag(dx: number, dy: number): void {
    this.goal.azimuth -= dx * 0.006;
    this.goal.elevation = clamp(this.goal.elevation + dy * 0.005, LIMIT.low, LIMIT.high);
  }

  /** `factor` mayor que 1 acerca. */
  zoom(factor: number): void {
    this.goal.span = clamp(this.goal.span / factor, LIMIT.near, LIMIT.far);
  }

  focus(x: number, z: number, span?: number): void {
    this.goal.x = x;
    this.goal.z = z;
    if (span !== undefined) this.goal.span = clamp(span, LIMIT.near, LIMIT.far);
  }

  home(): void {
    // Conserva el giro que haya elegido quien mira.
    Object.assign(this.goal, { span: HOME.span, x: HOME.x, z: HOME.z });
  }

  /** Devuelve si la cámara se ha movido de forma apreciable. */
  tick(dt: number, calm: boolean): boolean {
    const k = calm ? 1 : 1 - Math.exp(-dt * 4.5);
    let moved = false;
    for (const key of ['azimuth', 'elevation', 'span', 'x', 'z'] as const) {
      const left = this.goal[key] - this.now[key];
      if (Math.abs(left) > 1e-4) moved = true;
      this.now[key] += Math.abs(left) > 1e-4 ? left * k : left;
    }
    return moved;
  }
}
