/** Un solar del distrito: el centro de una torre y hacia dónde mira. */
export interface Parcel {
  x: number;
  z: number;
  /** Giro de la torre: su fachada da la espalda al centro. */
  turn: number;
}

/** Un anillo de tierra entre dos canales. */
export interface LandRing {
  inner: number;
  outer: number;
  /** Radio por el que pasan los centros de las torres. */
  mid: number;
  /** Cuántas torres tiene. */
  towers: number;
}

export interface District {
  parcels: Parcel[];
  rings: LandRing[];
  /** Radio de la isla del centro, la del proyector. */
  plaza: number;
  /** Radio de la costa exterior: donde acaban los anillos con proyectos. */
  reach: number;
}

const PLAZA = 13;
export const CANAL = 8;
const LAND = 21;
/** Torres que caben en cada anillo sin apretarse; una mide como mucho 15 × 15. */
export const CAPACITY = [8, 16, 26] as const;
/** La primera torre, delante y a la izquierda de donde empieza la cámara. */
const FIRST = -0.15;

/**
 * Ciudad en anillos, como la Atlántida de Platón: una isla en el centro y, alrededor, tierra y
 * agua por turnos. Los proyectos llenan los anillos de dentro afuera, así que añadir uno no mueve
 * de anillo a los demás. En cada anillo se reparten por igual.
 */
export function layoutDistrict(count: number): District {
  const n = Math.max(1, Math.floor(count));
  const parcels: Parcel[] = [];
  const rings: LandRing[] = [];
  let inner = PLAZA + CANAL;
  for (let k = 0; parcels.length < n; k++) {
    // Más allá de los límites de Myzum, el último anillo se repite más grande.
    const room = CAPACITY[k] ?? CAPACITY[CAPACITY.length - 1] ?? 1;
    const towers = Math.min(room, n - parcels.length);
    const mid = inner + LAND / 2;
    for (let i = 0; i < towers; i++) {
      // Cada anillo empieza a media torre del anterior: así se ven unas entre otras.
      const turn = FIRST + ((i + k * 0.5) / towers) * Math.PI * 2;
      parcels.push({ x: Math.sin(turn) * mid, z: Math.cos(turn) * mid, turn });
    }
    rings.push({ inner, outer: inner + LAND, mid, towers });
    inner += LAND + CANAL;
  }
  return { parcels, rings, plaza: PLAZA, reach: inner - CANAL };
}
