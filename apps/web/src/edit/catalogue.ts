import type { FurnitureKind, Locale } from '@myzum/shared';

/** El catálogo de muebles por categorías (ADR 0047), con su nombre en los dos idiomas. */
type Names = readonly [es: string, en: string];
interface Shelf {
  name: Names;
  /** Color de sus piezas en el plano. */
  tone: 'work' | 'rest' | 'decor';
  kinds: Partial<Record<FurnitureKind, Names>>;
}

export const SHELVES = {
  work: {
    name: ['Trabajo', 'Work'],
    tone: 'work',
    kinds: {
      desk: ['Mesa con pantalla', 'Desk with screen'],
      laptop: ['Mesa con portátil', 'Desk with laptop'],
      corner: ['Mesa en esquina', 'Corner desk'],
      dual: ['Mesa con dos pantallas', 'Two-screen desk'],
      standing: ['Mesa para estar de pie', 'Standing desk'],
      meeting: ['Mesa de reuniones', 'Meeting table'],
      board: ['Pizarra', 'Whiteboard'],
      printer: ['Impresora', 'Printer'],
      podium: ['Atril', 'Lectern'],
    },
  },
  machines: {
    name: ['Máquinas', 'Machines'],
    tone: 'work',
    kinds: {
      rack: ['Servidor', 'Server rack'],
      mainframe: ['Centro de datos', 'Data centre'],
      belt: ['Cinta de despliegue', 'Deploy belt'],
      vault: ['Caja fuerte', 'Safe'],
      beacon: ['Alarma', 'Alarm light'],
      holo: ['Mesa de hologramas', 'Hologram table'],
      dish: ['Antena parabólica', 'Satellite dish'],
      arm: ['Brazo robótico', 'Robot arm'],
      maker: ['Impresora 3D', '3D printer'],
      drone: ['Dron', 'Drone'],
      'video-wall': ['Pared de pantallas', 'Video wall'],
      screen: ['Pantalla', 'Screen'],
      tv: ['Mueble con tele', 'TV stand'],
      vintage: ['Tele antigua', 'Vintage TV'],
      radio: ['Radio', 'Radio'],
      speaker: ['Altavoz', 'Speaker'],
      'speaker-small': ['Altavoz pequeño', 'Small speaker'],
    },
  },
  tables: {
    name: ['Mesas', 'Tables'],
    tone: 'rest',
    kinds: {
      round: ['Mesa redonda con sillas', 'Round table with chairs'],
      booth: ['Reservado', 'Booth'],
      table: ['Mesa', 'Table'],
      'table-cloth': ['Mesa con mantel', 'Table with cloth'],
      'table-cross': ['Mesa de aspas', 'Trestle table'],
      'table-glass': ['Mesa de cristal', 'Glass table'],
      'low-table': ['Mesa baja', 'Coffee table'],
      'low-square': ['Mesa baja cuadrada', 'Square coffee table'],
      'glass-low': ['Mesa baja de cristal', 'Glass coffee table'],
      'glass-square': ['Mesita de cristal', 'Small glass table'],
      side: ['Mueble auxiliar', 'Sideboard'],
      'side-drawers': ['Auxiliar con cajones', 'Sideboard with drawers'],
    },
  },
  seats: {
    name: ['Asientos', 'Seats'],
    tone: 'rest',
    kinds: {
      chair: ['Silla', 'Chair'],
      'chair-soft': ['Silla acolchada', 'Padded chair'],
      'chair-modern': ['Silla moderna', 'Modern chair'],
      'chair-round': ['Silla redonda', 'Round chair'],
      stool: ['Taburete', 'Stool'],
      'stool-square': ['Taburete cuadrado', 'Square stool'],
      park: ['Banqueta', 'Small bench'],
      bench: ['Banco', 'Bench'],
      sofa: ['Sofá', 'Sofa'],
      'sofa-long': ['Sofá con diván', 'Sofa with chaise'],
      'sofa-corner': ['Sofá en esquina', 'Corner sofa'],
      'design-sofa': ['Sofá de diseño', 'Designer sofa'],
      'design-corner': ['Rinconera de diseño', 'Designer corner sofa'],
      armchair: ['Sillón', 'Armchair'],
      recliner: ['Sillón reclinable', 'Recliner'],
      'design-chair': ['Butaca de diseño', 'Designer armchair'],
      ottoman: ['Puf cuadrado', 'Ottoman'],
      beanbag: ['Puf blando', 'Bean bag'],
    },
  },
  kitchen: {
    name: ['Cocina', 'Kitchen'],
    tone: 'rest',
    kinds: {
      coffee: ['Cafetera', 'Coffee machine'],
      cabinet: ['Encimera', 'Worktop'],
      drawers: ['Encimera con cajones', 'Worktop with drawers'],
      sink: ['Fregadero', 'Sink'],
      stove: ['Cocina de gas', 'Gas cooker'],
      hob: ['Vitrocerámica', 'Electric cooker'],
      microwave: ['Microondas', 'Microwave'],
      toaster: ['Tostadora', 'Toaster'],
      blender: ['Batidora', 'Blender'],
      fridge: ['Nevera pequeña', 'Small fridge'],
      'fridge-tall': ['Nevera', 'Fridge'],
      'fridge-wide': ['Nevera grande', 'Large fridge'],
      bar: ['Barra', 'Bar'],
      vending: ['Máquina de comida', 'Vending machine'],
      water: ['Fuente de agua', 'Water cooler'],
    },
  },
  fun: {
    name: ['Ocio', 'Leisure'],
    tone: 'rest',
    kinds: {
      arcade: ['Recreativa', 'Arcade machine'],
      'ping-pong': ['Ping-pong', 'Ping-pong'],
      foosball: ['Futbolín', 'Table football'],
      pool: ['Billar', 'Pool table'],
      treadmill: ['Cinta de correr', 'Treadmill'],
      bike: ['Bicicleta', 'Bicycle'],
      telescope: ['Telescopio', 'Telescope'],
      bed: ['Cama', 'Bed'],
      bunk: ['Litera', 'Bunk bed'],
      'double-bed': ['Cama grande', 'Double bed'],
    },
  },
  plants: {
    name: ['Plantas', 'Plants'],
    tone: 'decor',
    kinds: {
      plant: ['Planta', 'Plant'],
      cactus: ['Arbusto pequeño', 'Small shrub'],
      succulent: ['Cactus', 'Cactus'],
      fern: ['Suculenta', 'Succulent'],
      palm: ['Palmera', 'Palm'],
      green: ['Pared vegetal', 'Green wall'],
      hedge: ['Seto', 'Hedge'],
      tree: ['Árbol', 'Tree'],
      flowers: ['Jardinera con flores', 'Flower box'],
      bonsai: ['Bonsái', 'Bonsai'],
      bamboo: ['Bambú', 'Bamboo'],
    },
  },
  light: {
    name: ['Luces', 'Lights'],
    tone: 'decor',
    kinds: {
      lamp: ['Lámpara de pie', 'Floor lamp'],
      'lamp-round': ['Lámpara redonda', 'Round floor lamp'],
      'lamp-table': ['Mesita con lámpara', 'Table with lamp'],
      'lamp-ball': ['Mesita con lámpara redonda', 'Table with round lamp'],
      neon: ['Letrero de neón', 'Neon sign'],
    },
  },
  storage: {
    name: ['Guardar', 'Storage'],
    tone: 'work',
    kinds: {
      bookcase: ['Estantería', 'Bookcase'],
      shelves: ['Estantería baja', 'Low shelves'],
      'bookcase-full': ['Estantería cerrada', 'Closed bookcase'],
      'bookcase-doors': ['Armario', 'Cupboard'],
      library: ['Biblioteca', 'Library'],
      lockers: ['Taquillas', 'Lockers'],
      boxes: ['Caja', 'Box'],
      'box-open': ['Caja abierta', 'Open box'],
      'box-stack': ['Cajas apiladas', 'Stacked boxes'],
      coats: ['Perchero', 'Coat stand'],
      bin: ['Papelera', 'Bin'],
    },
  },
  decor: {
    name: ['Decoración', 'Decoration'],
    tone: 'decor',
    kinds: {
      counter: ['Mostrador', 'Reception desk'],
      aquarium: ['Acuario', 'Aquarium'],
      partition: ['Mampara', 'Divider'],
      bear: ['Oso', 'Bear'],
      dragonfly: ['Libélula', 'Dragonfly'],
      trophy: ['Trofeo', 'Trophy'],
      globe: ['Globo terráqueo', 'Globe'],
      clock: ['Reloj de pie', 'Grandfather clock'],
      flag: ['Bandera', 'Flag'],
      fountain: ['Fuente', 'Fountain'],
      sculpture: ['Escultura', 'Sculpture'],
    },
  },
  rugs: {
    name: ['Alfombras', 'Rugs'],
    tone: 'decor',
    kinds: {
      rug: ['Alfombra', 'Rug'],
      'rug-soft': ['Alfombra de puntas redondas', 'Rounded rug'],
      'rug-square': ['Alfombra cuadrada', 'Square rug'],
      'rug-round': ['Alfombra redonda', 'Round rug'],
      'rug-red': ['Alfombra granate', 'Burgundy rug'],
      doormat: ['Felpudo', 'Doormat'],
    },
  },
  bath: {
    name: ['Aseo', 'Bathroom'],
    tone: 'rest',
    kinds: {
      toilet: ['Váter', 'Toilet'],
      'toilet-square': ['Váter moderno', 'Modern toilet'],
      basin: ['Lavabo', 'Washbasin'],
      'basin-square': ['Lavabo cuadrado', 'Square washbasin'],
      shower: ['Ducha', 'Shower'],
      'shower-round': ['Ducha redonda', 'Round shower'],
      bathtub: ['Bañera', 'Bathtub'],
      washer: ['Lavadora', 'Washing machine'],
      dryer: ['Secadora', 'Dryer'],
      'tower-wash': ['Lavadora y secadora', 'Washer and dryer'],
    },
  },
} as const satisfies Record<string, Shelf>;
export type ShelfId = keyof typeof SHELVES;
export const SHELF_IDS = Object.keys(SHELVES) as ShelfId[];

export interface Entry {
  kind: FurnitureKind;
  shelf: ShelfId;
  names: Names;
}
export const ENTRIES: readonly Entry[] = SHELF_IDS.flatMap((shelf) =>
  Object.entries(SHELVES[shelf].kinds).map(([kind, names]) => ({
    ...{ kind: kind as FurnitureKind, shelf },
    names: names as Names,
  })),
);
const BY_KIND = new Map(ENTRIES.map((e) => [e.kind, e]));

const inLocale = ([es, en]: Names, locale: Locale) => (locale === 'es' ? es : en);
export const shelfName = (id: ShelfId, locale: Locale) => inLocale(SHELVES[id].name, locale);
export function nameOf(kind: FurnitureKind, locale: Locale): string {
  const entry = BY_KIND.get(kind);
  return entry ? inLocale(entry.names, locale) : kind;
}
export function toneOf(kind: FurnitureKind): Shelf['tone'] {
  const entry = BY_KIND.get(kind);
  return entry ? SHELVES[entry.shelf].tone : 'decor';
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Busca por nombre o categoría, sin fijarse en tildes ni mayúsculas y en los dos idiomas. */
export function search(text: string): Entry[] {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return ENTRIES.filter((e) => {
    const all = plain([...e.names, ...SHELVES[e.shelf].name].join(' '));
    return words.every((w) => all.includes(w));
  });
}
