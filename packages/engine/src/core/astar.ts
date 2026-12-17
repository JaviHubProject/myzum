import type { Cell, Grid } from './grid.ts';

const SQRT2 = Math.SQRT2;
const NEIGHBOURS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** Heurística octil: admisible y consistente para movimiento en 8 direcciones. */
function octile(a: Cell, b: Cell): number {
  const dx = Math.abs(a.i - b.i);
  const dz = Math.abs(a.j - b.j);
  return Math.max(dx, dz) + (SQRT2 - 1) * Math.min(dx, dz);
}

/** Lee un array tipado sin `!`: con noUncheckedIndexedAccess el índice puede faltar. */
const at = (a: ArrayLike<number>, k: number, fallback: number) => a[k] ?? fallback;

/**
 * Montículo binario mínimo de índices de celda. Cada entrada guarda **su propia
 * prioridad** (el f del momento en que se metió): si se leyera f[] en vivo, al bajar el f
 * de una celda que ya está dentro su entrada cambiaría de clave sin reordenarse y el
 * montículo dejaría de sacar el mínimo. Las entradas obsoletas se descartan al sacarlas.
 */
class MinHeap {
  private readonly items: number[] = [];
  private readonly keys: number[] = [];
  get size() {
    return this.items.length;
  }
  private key(k: number): number {
    return this.keys[k] ?? Infinity;
  }
  private swap(x: number, y: number) {
    const a = this.items;
    const b = this.keys;
    const ta = at(a, x, -1);
    const tb = at(b, x, Infinity);
    a[x] = at(a, y, -1);
    b[x] = at(b, y, Infinity);
    a[y] = ta;
    b[y] = tb;
  }
  push(n: number, key: number) {
    this.items.push(n);
    this.keys.push(key);
    let k = this.items.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (this.key(p) <= this.key(k)) break;
      this.swap(p, k);
      k = p;
    }
  }
  /** Saca el mínimo (−1 si está vacío). */
  pop(): number {
    const a = this.items;
    const b = this.keys;
    const top = at(a, 0, -1);
    const last = a.pop();
    const lastKey = b.pop();
    if (last !== undefined && lastKey !== undefined && a.length > 0) {
      a[0] = last;
      b[0] = lastKey;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < a.length && this.key(l) < this.key(m)) m = l;
        if (r < a.length && this.key(r) < this.key(m)) m = r;
        if (m === k) break;
        this.swap(m, k);
        k = m;
      }
    }
    return top;
  }
}

/**
 * A* en 8 direcciones **sin cortar esquinas**: un paso diagonal solo se permite si las
 * dos celdas ortogonales que lo flanquean están libres (los agentes no atraviesan el
 * canto de un escritorio ni de un tabique).
 *
 * Devuelve la lista de celdas desde `start` hasta `goal`, ambas incluidas, o `null` si no
 * hay camino o alguno de los extremos está bloqueado.
 */
export function findPath(grid: Grid, start: Cell, goal: Cell): Cell[] | null {
  if (grid.isBlocked(start.i, start.j) || grid.isBlocked(goal.i, goal.j)) return null;
  const n = grid.width * grid.height;
  const g = new Float64Array(n).fill(Infinity);
  const from = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const s = grid.index(start.i, start.j);
  const t = grid.index(goal.i, goal.j);
  g[s] = 0;
  const open = new MinHeap();
  open.push(s, octile(start, goal));

  while (open.size > 0) {
    const cur = open.pop();
    if (cur === t) break;
    if (closed[cur]) continue; // entrada obsoleta del montículo
    closed[cur] = 1;
    const ci = cur % grid.width;
    const cj = (cur - ci) / grid.width;
    for (const [di, dj] of NEIGHBOURS) {
      const ni = ci + di;
      const nj = cj + dj;
      if (grid.isBlocked(ni, nj)) continue;
      const diagonal = di !== 0 && dj !== 0;
      if (diagonal && (grid.isBlocked(ci + di, cj) || grid.isBlocked(ci, cj + dj))) continue;
      const nIdx = grid.index(ni, nj);
      if (closed[nIdx]) continue;
      const ng = at(g, cur, Infinity) + (diagonal ? SQRT2 : 1);
      if (ng < at(g, nIdx, Infinity)) {
        g[nIdx] = ng;
        from[nIdx] = cur;
        open.push(nIdx, ng + octile({ i: ni, j: nj }, goal));
      }
    }
  }

  if (s !== t && at(from, t, -1) === -1) return null;
  const path: Cell[] = [];
  for (let c = t; c !== -1; c = c === s ? -1 : at(from, c, -1)) {
    const i = c % grid.width;
    path.push({ i, j: (c - i) / grid.width });
  }
  return path.reverse();
}

/** Quita los puntos intermedios de tramos rectos: deja solo los giros (waypoints). */
export function simplifyPath(path: readonly Cell[]): Cell[] {
  const out: Cell[] = [];
  path.forEach((b, k) => {
    const a = path[k - 1];
    const c = path[k + 1];
    if (!a || !c || b.i - a.i !== c.i - b.i || b.j - a.j !== c.j - b.j) out.push(b);
  });
  return out;
}

/** Longitud del camino en celdas (1 por paso recto, √2 por diagonal). */
export function pathLength(path: readonly Cell[]): number {
  let len = 0;
  path.forEach((b, k) => {
    const a = path[k - 1];
    if (!a) return;
    const dx = Math.abs(b.i - a.i);
    const dz = Math.abs(b.j - a.j);
    len += dx && dz ? SQRT2 : dx + dz;
  });
  return len;
}
