/** Cuánto se puede inclinar el anillo, en grados, y desde dónde empieza. */
const TILT = { start: 7, min: -32, max: 40 } as const;
/** Separación máxima entre tarjetas: con pocas, un anillo repartido dejaría huecos enormes. */
const MAX_STEP = 60;
const SPIN = 9; // grados por segundo

const mod = (a: number, n: number) => ((a % n) + n) % n;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** El mismo ángulo entre -180 y 180: el camino corto. */
export const shortAngle = (deg: number) => mod(deg + 180, 360) - 180;

/**
 * Movimiento del anillo de tarjetas, sin DOM. Con seis o más da la vuelta entera. Con menos
 * es un arco con principio y fin, que se mece de un lado a otro en vez de girar en vacío.
 */
export class Ring {
  readonly n: number;
  readonly step: number;
  readonly closed: boolean;
  rot = 0;
  tilt: number = TILT.start;
  #goal: number | null = null;
  /** Segundos que faltan para volver a girar solo. */
  #rest = 1.5;
  #dir = 1;
  #from: { rot: number; tilt: number } | null = null;

  constructor(n: number, front = 0) {
    this.n = Math.max(1, n);
    this.step = Math.min(MAX_STEP, 360 / this.n);
    this.closed = this.n * this.step > 359.9;
    this.rot = clamp(front, 0, this.n - 1) * this.step;
  }

  get #last(): number {
    return (this.n - 1) * this.step;
  }

  /** La tarjeta que está delante. */
  get front(): number {
    const i = Math.round(this.rot / this.step);
    return this.closed ? mod(i, this.n) : clamp(i, 0, this.n - 1);
  }

  /** Ángulo de una tarjeta respecto al frente: 0 es delante; 180, detrás. */
  angleOf(i: number): number {
    return shortAngle(i * this.step - this.rot);
  }

  /** Lleva una tarjeta al frente por el camino corto. */
  to(i: number): void {
    const target = clamp(i, 0, this.n - 1) * this.step;
    this.#goal = this.closed ? this.rot + shortAngle(target - this.rot) : target;
    this.#rest = 4;
  }

  /** Tarjeta siguiente (1) o anterior (-1). En un arco se para en los extremos. */
  move(delta: number): number {
    const i = this.#goal === null ? this.front : Math.round(this.#goal / this.step);
    const next = this.closed ? mod(i + delta, this.n) : clamp(i + delta, 0, this.n - 1);
    this.to(next);
    return next;
  }

  lean(deg: number): void {
    this.tilt = clamp(this.tilt + deg, TILT.min, TILT.max);
    this.#rest = Math.max(this.#rest, 2.5);
  }

  grab(): void {
    this.#from = { rot: this.rot, tilt: this.tilt };
    this.#goal = null;
  }

  /** Arrastre en píxeles desde donde se agarró. */
  drag(dx: number, dy: number): void {
    if (!this.#from) return;
    const rot = this.#from.rot - dx * 0.25;
    // En un arco, un poco de holgura en los extremos para que se note el tope.
    this.rot = this.closed ? rot : clamp(rot, -this.step / 3, this.#last + this.step / 3);
    this.tilt = clamp(this.#from.tilt + dy * 0.14, TILT.min, TILT.max);
  }

  drop(): void {
    if (!this.#from) return;
    this.#from = null;
    this.to(this.front);
    this.#rest = 2.5;
  }

  /** Avanza `dt` segundos. `calm`: sin animaciones, los cambios son inmediatos. */
  tick(dt: number, { spin, calm }: { spin: boolean; calm: boolean }): void {
    if (this.#from) return;
    if (this.#goal !== null) {
      const left = this.#goal - this.rot;
      this.rot += calm ? left : left * (1 - Math.exp(-dt * 7));
      if (Math.abs(this.#goal - this.rot) < 0.05) {
        this.rot = this.#goal;
        this.#goal = null;
      }
      return;
    }
    if (!spin || calm || this.n < 2) return;
    this.#rest -= dt;
    if (this.#rest >= 0) return;
    this.rot += this.#dir * SPIN * dt * Math.min(1, -this.#rest);
    if (!this.closed && (this.rot >= this.#last || this.rot <= 0)) {
      this.#dir = this.rot <= 0 ? 1 : -1;
      this.rot = clamp(this.rot, 0, this.#last);
      this.#rest = 1.5;
    }
  }
}
