const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export interface Pose {
  /** Giro alrededor del objetivo, en radianes. */
  azimuth: number;
  /** Altura de la mirada: 0 es a ras de suelo; π/2, desde arriba. */
  elevation: number;
  /** Ancho de escena que cabe en la zona libre de la vista. Menos es más cerca. */
  span: number;
  x: number;
  y: number;
  z: number;
  /** Campo de visión en grados: estrecho, casi isométrico; abierto, con perspectiva. */
  fov: number;
}

/** Hasta dónde se puede mover quien mira, en cada nivel. */
export interface Limits {
  low: number;
  high: number;
  near: number;
  far: number;
}

/** Vista general de una oficina centrada en el origen. */
export const HOME: Readonly<Pose> = {
  azimuth: Math.PI / 4,
  elevation: 0.62,
  span: 15.6,
  x: 0,
  y: 0.2,
  z: 0,
  fov: 10,
};
export const OFFICE_LIMITS: Limits = { low: 0.22, high: 1.35, near: 3.2, far: 26 };

const KEYS = ['azimuth', 'elevation', 'span', 'x', 'y', 'z', 'fov'] as const;

/** Cámara en órbita, sin Three: una pose a la que se va llegando con suavidad. */
export class Orbit {
  readonly now: Pose;
  readonly goal: Pose;
  readonly home: Pose;
  limits: Limits;

  constructor(from: Partial<Pose> = {}, home: Readonly<Pose> = HOME, limits = OFFICE_LIMITS) {
    this.home = { ...home };
    this.goal = { ...home };
    this.now = { ...home, ...from };
    this.limits = limits;
  }

  drag(dx: number, dy: number): void {
    this.goal.azimuth -= dx * 0.006;
    const { low, high } = this.limits;
    this.goal.elevation = clamp(this.goal.elevation + dy * 0.005, low, high);
  }

  /** `factor` mayor que 1 acerca. */
  zoom(factor: number): void {
    this.goal.span = clamp(this.goal.span / factor, this.limits.near, this.limits.far);
  }

  focus(x: number, z: number, span?: number): void {
    this.goal.x = x;
    this.goal.z = z;
    if (span !== undefined) this.goal.span = clamp(span, this.limits.near, this.limits.far);
  }

  /** Cambia de nivel: nueva vista general y nuevos límites. */
  settle(home: Readonly<Pose>, limits: Limits): void {
    Object.assign(this.home, home);
    this.limits = limits;
    Object.assign(this.goal, home, { azimuth: this.goal.azimuth });
  }

  reset(): void {
    // Conserva el giro y la altura que haya elegido quien mira.
    const { span, x, y, z, fov } = this.home;
    Object.assign(this.goal, { span, x, y, z, fov });
  }

  /** Devuelve si la cámara se ha movido de forma apreciable. */
  tick(dt: number, calm: boolean): boolean {
    const k = calm ? 1 : 1 - Math.exp(-dt * 4);
    let moved = false;
    for (const key of KEYS) {
      const left = this.goal[key] - this.now[key];
      const far = Math.abs(left) > 1e-4;
      if (far) moved = true;
      this.now[key] += far ? left * k : left;
    }
    return moved;
  }
}
