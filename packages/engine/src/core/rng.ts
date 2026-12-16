/**
 * PRNG determinista (mulberry32). El motor lo usa para el comportamiento de los agentes
 * (paseos, cafés, emotes) y los tests para reproducir escenarios. La semilla del cliente
 * sale de `crypto.getRandomValues` (no de la hora), así no correlaciona con nada.
 */
export interface Rng {
  /** Número en [0, 1). */
  next(): number;
  /** Entero en [min, max]. */
  int(min: number, max: number): number;
  /** Elemento aleatorio (lanza si la lista está vacía). */
  pick<T>(items: readonly T[]): T;
  /** Duración aleatoria con distribución exponencial de media `mean`. */
  exp(mean: number): number;
}

export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (items) => {
      const item = items[Math.floor(next() * items.length)];
      if (item === undefined) throw new RangeError('pick de una lista vacía');
      return item;
    },
    exp: (mean) => -mean * Math.log(1 - next()),
  };
}
