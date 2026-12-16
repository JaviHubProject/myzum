/** Celda de la rejilla: i = columna (eje x), j = fila (eje z). */
export interface Cell {
  i: number;
  j: number;
}

/** Rectángulo en celdas: [x, x + w) × [z, z + d). */
export interface CellRect {
  x: number;
  z: number;
  w: number;
  d: number;
}

/**
 * Rejilla de navegación de una oficina. Solo guarda qué celdas están bloqueadas
 * (paredes, tabiques, muebles); la escena 3D se construye aparte a partir del preset.
 */
export class Grid {
  readonly width: number;
  readonly height: number;
  private readonly blocked: Uint8Array;

  constructor(width: number, height: number) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
      throw new RangeError(`rejilla inválida ${width}×${height}`);
    }
    this.width = width;
    this.height = height;
    this.blocked = new Uint8Array(width * height);
  }

  index(i: number, j: number): number {
    return j * this.width + i;
  }

  inBounds(i: number, j: number): boolean {
    return i >= 0 && j >= 0 && i < this.width && j < this.height;
  }

  /** Fuera de la rejilla cuenta como bloqueado. */
  isBlocked(i: number, j: number): boolean {
    return !this.inBounds(i, j) || this.blocked[this.index(i, j)] === 1;
  }

  setBlocked(i: number, j: number, value = true): void {
    if (this.inBounds(i, j)) this.blocked[this.index(i, j)] = value ? 1 : 0;
  }

  blockRect(r: CellRect, value = true): void {
    for (let j = r.z; j < r.z + r.d; j++)
      for (let i = r.x; i < r.x + r.w; i++) this.setBlocked(i, j, value);
  }

  clone(): Grid {
    const g = new Grid(this.width, this.height);
    g.blocked.set(this.blocked);
    return g;
  }
}
