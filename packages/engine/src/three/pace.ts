/** Un escalón de detalle: cuánto se reduce la resolución y si hay sombras. */
export interface Level {
  scale: number;
  shadows: boolean;
}
export const LEVELS: readonly [Level, ...Level[]] = [
  { scale: 1, shadows: true },
  { scale: 0.8, shadows: true },
  { scale: 0.8, shadows: false },
  { scale: 0.62, shadows: false },
  { scale: 0.5, shadows: false },
];

/** Por encima de esto (unos 45 fotogramas por segundo) se nota que va a tirones. */
const SLOW_MS = 22;
/** Fotogramas que no cuentan tras un cambio: el navegador aún está preparando cosas. */
const WARM_UP = 12;
/** Cada medida dura esto, lo que antes llegue. */
const SAMPLE = { frames: 40, ms: 900, least: 4 } as const;
/** Una bajada tiene que ahorrar al menos un 5 %. */
const WORTH_IT = 0.95;

/**
 * Regula el detalle según lo que tarda cada fotograma en este equipo. Solo baja, y si bajar no
 * ayuda deshace el último cambio y para: hay pantallas y ahorros de energía que limitan los
 * fotogramas, y ahí perder nitidez no arregla nada.
 */
export class Pace {
  #level: number;
  #skip = WARM_UP;
  #times: number[] = [];
  #total = 0;
  #before = Infinity;
  #done = false;

  constructor(level = 0) {
    this.#level = Math.min(Math.max(0, level), LEVELS.length - 1);
  }

  get index(): number {
    return this.#level;
  }

  get level(): Level {
    return LEVELS[this.#level] ?? LEVELS[0];
  }

  /** Lo que ha tardado un fotograma. Devuelve si hay que aplicar otro escalón. */
  frame(ms: number): boolean {
    // Más de un segundo no es un fotograma lento: es una pestaña que vuelve.
    if (this.#done || ms > 1000) return false;
    if (this.#skip > 0) {
      // Un equipo muy lento no puede esperar doce fotogramas.
      this.#skip -= ms > 100 ? 4 : 1;
      return false;
    }
    this.#times.push(ms);
    this.#total += ms;
    const { length } = this.#times;
    if (length < SAMPLE.frames && (this.#total < SAMPLE.ms || length < SAMPLE.least)) return false;
    const median = this.#times.sort((a, b) => a - b)[length >> 1] ?? 0;
    this.#times = [];
    this.#total = 0;

    if (median <= SLOW_MS) {
      this.#before = Infinity;
      return false;
    }
    const helped = median < this.#before * WORTH_IT;
    if (!helped) {
      this.#done = true;
      this.#level -= 1;
      return true;
    }
    if (this.#level === LEVELS.length - 1) {
      this.#done = true;
      return false;
    }
    this.#before = median;
    this.#level += 1;
    this.#skip = WARM_UP;
    return true;
  }
}
