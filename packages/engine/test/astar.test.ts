import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { findPath, Grid, pathLength, simplifyPath } from '../src/core/index.ts';
import type { Cell } from '../src/core/index.ts';

/** Comprueba que un camino es válido: pasos de una celda, sin bloqueos ni esquinas cortadas. */
function assertValid(grid: Grid, path: Cell[]) {
  for (const c of path) expect(grid.isBlocked(c.i, c.j)).toBe(false);
  for (let k = 1; k < path.length; k++) {
    const a = path[k - 1]!;
    const b = path[k]!;
    const di = b.i - a.i;
    const dj = b.j - a.j;
    expect(Math.max(Math.abs(di), Math.abs(dj))).toBe(1);
    if (di && dj) {
      expect(grid.isBlocked(a.i + di, a.j)).toBe(false);
      expect(grid.isBlocked(a.i, a.j + dj)).toBe(false);
    }
  }
}

/** Dijkstra de referencia con las mismas reglas de movimiento. */
function referenceCost(grid: Grid, s: Cell, t: Cell): number {
  const dist = new Map<string, number>([[`${s.i},${s.j}`, 0]]);
  const queue: [number, Cell][] = [[0, s]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [d, c] = queue.shift()!;
    if (c.i === t.i && c.j === t.j) return d;
    if (d > (dist.get(`${c.i},${c.j}`) ?? Infinity)) continue;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const n = { i: c.i + di, j: c.j + dj };
        if (grid.isBlocked(n.i, n.j)) continue;
        if (di && dj && (grid.isBlocked(c.i + di, c.j) || grid.isBlocked(c.i, c.j + dj))) continue;
        const nd = d + (di && dj ? Math.SQRT2 : 1);
        if (nd < (dist.get(`${n.i},${n.j}`) ?? Infinity)) {
          dist.set(`${n.i},${n.j}`, nd);
          queue.push([nd, n]);
        }
      }
  }
  return Infinity;
}

const arb = fc.record({
  w: fc.integer({ min: 2, max: 12 }),
  h: fc.integer({ min: 2, max: 12 }),
  walls: fc.array(fc.tuple(fc.nat(11), fc.nat(11)), { maxLength: 40 }),
  s: fc.tuple(fc.nat(11), fc.nat(11)),
  t: fc.tuple(fc.nat(11), fc.nat(11)),
});

/** Propiedad: en una rejilla aleatoria, A* da un camino válido y de coste mínimo. */
const optimal = () =>
  fc.property(arb, ({ w, h, walls, s, t }) => {
    const g = new Grid(w, h);
    for (const [i, j] of walls) g.setBlocked(i % w, j % h);
    const start = { i: s[0] % w, j: s[1] % h };
    const goal = { i: t[0] % w, j: t[1] % h };
    g.setBlocked(start.i, start.j, false);
    g.setBlocked(goal.i, goal.j, false);
    const path = findPath(g, start, goal);
    const ref = referenceCost(g, start, goal);
    if (path === null) return ref === Infinity;
    assertValid(g, path);
    return Math.abs(pathLength(path) - ref) < 1e-9;
  });

describe('findPath (A*)', () => {
  it('va en línea recta si no hay obstáculos', () => {
    const path = findPath(new Grid(10, 3), { i: 0, j: 1 }, { i: 9, j: 1 });
    expect(path).toHaveLength(10);
    expect(simplifyPath(path!)).toEqual([
      { i: 0, j: 1 },
      { i: 9, j: 1 },
    ]);
  });

  it('no corta esquinas: rodea el canto en vez de pasar en diagonal', () => {
    // . X
    // . .   de (0,0) a (1,1): la diagonal rozaría el bloque en (1,0).
    const g = new Grid(2, 2);
    g.setBlocked(1, 0);
    const path = findPath(g, { i: 0, j: 0 }, { i: 1, j: 1 })!;
    expect(path).toEqual([
      { i: 0, j: 0 },
      { i: 0, j: 1 },
      { i: 1, j: 1 },
    ]);
  });

  it('no pasa entre dos bloques en diagonal', () => {
    const g = new Grid(2, 2);
    g.setBlocked(1, 0);
    g.setBlocked(0, 1);
    expect(findPath(g, { i: 0, j: 0 }, { i: 1, j: 1 })).toBeNull();
  });

  it('devuelve null si el destino está bloqueado, fuera de la rejilla o aislado', () => {
    const g = new Grid(5, 5);
    g.setBlocked(4, 4);
    expect(findPath(g, { i: 0, j: 0 }, { i: 4, j: 4 })).toBeNull();
    expect(findPath(g, { i: 0, j: 0 }, { i: 9, j: 9 })).toBeNull();
    g.blockRect({ x: 2, z: 0, w: 1, d: 5 });
    expect(findPath(g, { i: 0, j: 0 }, { i: 3, j: 0 })).toBeNull();
  });

  it('origen igual a destino', () => {
    expect(findPath(new Grid(3, 3), { i: 1, j: 1 }, { i: 1, j: 1 })).toEqual([{ i: 1, j: 1 }]);
  });

  // Regresión: el montículo leía f[] en vivo, así que al bajar el f de un nodo que ya
  // estaba dentro se rompía el orden y A* cerraba nodos con un g que no era el mínimo.
  it('regresión (semilla 570554992): camino óptimo en el contraejemplo encontrado', () => {
    const g = new Grid(5, 8);
    for (const [i, j] of [
      [4, 7],
      [4, 4],
      [1, 1],
    ] as const)
      g.setBlocked(i, j);
    const start = { i: 4, j: 6 };
    const goal = { i: 0, j: 1 };
    const path = findPath(g, start, goal);
    expect(path).not.toBeNull();
    assertValid(g, path!);
    expect(pathLength(path!)).toBeCloseTo(4 * Math.SQRT2 + 1, 9);
    expect(pathLength(path!)).toBeCloseTo(referenceCost(g, start, goal), 9);
  });

  it('en rejillas aleatorias es válido y óptimo (igual coste que Dijkstra)', () => {
    fc.assert(optimal(), { numRuns: 5000 });
  });

  it('regresión: la ejecución de fast-check que lo encontró (semilla 570554992)', () => {
    fc.assert(optimal(), { seed: 570554992, path: '10844:32:36:37', endOnFailure: true });
  });
});
