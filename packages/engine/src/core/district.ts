/** Un solar del distrito: el centro de una torre. */
export interface Parcel {
  x: number;
  z: number;
}

/** Un muelle: isla rectangular con una fila de torres. */
export interface Quay {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface District {
  parcels: Parcel[];
  quays: Quay[];
  /** Medio ancho y medio fondo de todo el distrito. */
  half: { x: number; z: number };
}

/** Distancia entre torres de un muelle y entre muelles. Una torre mide como mucho 15 × 15. */
export const PITCH = { x: 24, z: 33 } as const;
const QUAY_DEPTH = 23;
/** Un distrito de una o dos torres también necesita un muelle con sitio alrededor. */
const MIN_WIDTH = 3 * PITCH.x;

/**
 * Reparte de 1 a 50 proyectos en filas de torres separadas por canales. Un poco más ancho
 * que hondo, que es como mejor se ve; las filas incompletas van centradas y al fondo.
 */
export function layoutDistrict(count: number): District {
  const n = Math.max(1, Math.floor(count));
  const cols = Math.min(n, Math.ceil(Math.sqrt(n * 1.5)));
  const rows = Math.ceil(n / cols);
  const parcels: Parcel[] = [];
  const quays: Quay[] = [];
  const width = Math.max(MIN_WIDTH, cols * PITCH.x + 10);
  for (let row = 0; row < rows; row++) {
    const inRow = Math.min(cols, n - row * cols);
    const z = ((rows - 1) / 2 - row) * PITCH.z;
    for (let col = 0; col < inRow; col++) {
      parcels.push({ x: (col - (inRow - 1) / 2) * PITCH.x, z });
    }
    quays.push({ x: 0, z, w: width, d: QUAY_DEPTH });
  }
  return {
    parcels,
    quays,
    half: { x: width / 2, z: ((rows - 1) * PITCH.z + QUAY_DEPTH) / 2 },
  };
}
