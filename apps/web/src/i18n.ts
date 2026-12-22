import type {
  AgentRole,
  Locale,
  LocalizedText,
  PageLinkKind,
  ProjectLinkKind,
  VisitorMode,
} from '@myzum/shared';
import type { AgentState } from '@myzum/engine';
import type { View } from './header.ts';

interface Strings {
  projects: string;
  skip: string;
  pageOf: (name: string) => string;
  /** Texto de cada enlace: lo pone la web, no el dueño (ADR 0026). */
  links: Record<PageLinkKind | ProjectLinkKind, string>;
  linksOf: (name: string) => string;
  stack: string;
  view: string;
  views: Record<View, string>;
  visitMode: string;
  modeName: Record<VisitorMode, string>;
  /** Qué enseña cada modo. */
  mode: Record<VisitorMode, string>;
  /** Simulación elegida por quien mira, no asignada: el servidor sí ha enviado su modo. */
  simView: string;
  size: (rooms: number, agents: number) => string;
  tip: string;
  tipOne: string;
  pause: string;
  resume: string;
  city: {
    scene: string;
    tip: string;
    enter: string;
    loading: string;
    failed: string;
  };
  office: {
    scene: (project: string) => string;
    back: Record<Exclude<View, 'text'>, string>;
    whole: string;
    loading: string;
    tip: string;
    /** Aviso de que lo que se ve es ambiente y no datos del repositorio. */
    ambient: string;
    doing: Record<AgentState, string>;
    failed: string;
    asText: string;
  };
  roles: Record<AgentRole, string>;
  commonRoom: string;
  emptyRoom: string;
  noOffice: string;
  noProjects: string;
  otherLanguage: string;
  missing: { title: string; text: string };
  error: { title: string; text: string; retry: string };
}

export const STRINGS: Record<Locale, Strings> = {
  es: {
    projects: 'Proyectos',
    skip: 'Ir a los proyectos',
    pageOf: (name) => `Página de ${name}`,
    links: {
      code: 'Código',
      site: 'Ver la web',
      docs: 'Documentación',
      video: 'Vídeo',
      github: 'GitHub',
      gitlab: 'GitLab',
      linkedin: 'LinkedIn',
      web: 'Web',
      blog: 'Blog',
      cv: 'CV',
    },
    linksOf: (name) => `Enlaces de ${name}`,
    stack: 'Tecnologías',
    view: 'Vista',
    views: { city: 'Ciudad', cards: 'Tarjetas', text: 'Texto' },
    visitMode: 'Cuánto detalle quieres ver',
    modeName: { full: 'Completo', safe: 'Seguro', sim: 'Simulación' },
    size: (rooms, agents) =>
      `${rooms} ${rooms === 1 ? 'sala' : 'salas'}, ${agents} ${agents === 1 ? 'agente' : 'agentes'}`,
    tip: 'Arrastra para girar o inclinar. Pulsa la tarjeta de delante para abrirla.',
    tipOne: 'Pulsa la tarjeta para abrirla.',
    pause: 'Parar el giro',
    resume: 'Volver a girar',
    city: {
      scene: 'Ciudad en 3D: cada torre es un proyecto',
      tip: 'Arrastra para girar. Pulsa una torre para entrar.',
      enter: 'Entrar',
      loading: 'Levantando la ciudad…',
      failed: 'Este navegador no puede mostrar la ciudad en 3D.',
    },
    office: {
      scene: (project) => `Oficina de ${project} en 3D`,
      back: { city: 'Volver a la ciudad', cards: 'Volver a las tarjetas' },
      whole: 'Ver toda la oficina',
      loading: 'Montando la oficina…',
      tip: 'Arrastra para girar. Rueda o pellizco para acercarte.',
      ambient:
        'Los agentes están en reposo. Lo que hacen todavía no refleja lo que pasa en el repositorio.',
      doing: {
        seated: 'En su mesa',
        walking: 'De paseo por la oficina',
        running: 'Con prisa',
        interacting: 'Preparando un café',
        emote: 'Celebrando algo',
        idle: 'Estirando las piernas',
      },
      failed: 'No se ha podido abrir la oficina en 3D.',
      asText: 'Verla en texto',
    },
    mode: {
      full: 'Modo completo: ves lo que su dueño ha decidido enseñar.',
      safe: 'Modo seguro: no se enseñan autores, ramas ni alertas.',
      sim: 'Modo simulación: la actividad es inventada y no sale ningún dato real.',
    },
    simView: 'Modo simulación: la actividad que ves es inventada.',
    roles: {
      frontend: 'interfaz',
      backend: 'servidor',
      data: 'datos',
      devops: 'CI/CD',
      security: 'seguridad',
      observability: 'observabilidad',
    },
    commonRoom: 'Zona común',
    emptyRoom: 'Sin agente asignado',
    noOffice: 'Este tipo de oficina todavía no está construido.',
    noProjects: 'Aún no hay proyectos públicos en esta página.',
    otherLanguage: 'English',
    missing: {
      title: 'Aquí no hay ninguna página',
      text: 'Comprueba que la dirección está bien escrita.',
    },
    error: {
      title: 'No se ha podido cargar la página',
      text: 'Puede ser tu conexión o que el servicio esté al límite de hoy.',
      retry: 'Volver a intentarlo',
    },
  },
  en: {
    projects: 'Projects',
    skip: 'Skip to projects',
    pageOf: (name) => `${name}’s page`,
    links: {
      code: 'Code',
      site: 'Visit the site',
      docs: 'Docs',
      video: 'Video',
      github: 'GitHub',
      gitlab: 'GitLab',
      linkedin: 'LinkedIn',
      web: 'Website',
      blog: 'Blog',
      cv: 'CV',
    },
    linksOf: (name) => `${name} links`,
    stack: 'Technologies',
    view: 'View',
    views: { city: 'City', cards: 'Cards', text: 'Text' },
    visitMode: 'How much detail you want to see',
    modeName: { full: 'Full', safe: 'Safe', sim: 'Simulation' },
    size: (rooms, agents) =>
      `${rooms} ${rooms === 1 ? 'room' : 'rooms'}, ${agents} ${agents === 1 ? 'agent' : 'agents'}`,
    tip: 'Drag to spin or tilt. Press the front card to open it.',
    tipOne: 'Press the card to open it.',
    pause: 'Stop spinning',
    resume: 'Spin again',
    city: {
      scene: 'City in 3D: each tower is a project',
      tip: 'Drag to turn. Press a tower to go in.',
      enter: 'Go in',
      loading: 'Raising the city…',
      failed: 'This browser cannot show the city in 3D.',
    },
    office: {
      scene: (project) => `${project} office in 3D`,
      back: { city: 'Back to the city', cards: 'Back to the cards' },
      whole: 'See the whole office',
      loading: 'Setting up the office…',
      tip: 'Drag to turn. Scroll or pinch to get closer.',
      ambient: 'The agents are idling. What they do does not reflect the repository yet.',
      doing: {
        seated: 'At their desk',
        walking: 'Walking around the office',
        running: 'In a hurry',
        interacting: 'Making coffee',
        emote: 'Celebrating something',
        idle: 'Stretching their legs',
      },
      failed: 'The 3D office could not be opened.',
      asText: 'See it as text',
    },
    mode: {
      full: 'Full mode: you see what the owner chose to show.',
      safe: 'Safe mode: no authors, branches or alerts are shown.',
      sim: 'Simulation mode: the activity is made up and no real data is sent.',
    },
    simView: 'Simulation mode: the activity you see is made up.',
    roles: {
      frontend: 'frontend',
      backend: 'backend',
      data: 'data',
      devops: 'CI/CD',
      security: 'security',
      observability: 'observability',
    },
    commonRoom: 'Common area',
    emptyRoom: 'No agent assigned',
    noOffice: 'This kind of office has not been built yet.',
    noProjects: 'There are no public projects on this page yet.',
    otherLanguage: 'Español',
    missing: {
      title: 'There is no page here',
      text: 'Check that the address is spelled correctly.',
    },
    error: {
      title: 'The page could not be loaded',
      text: 'It may be your connection, or the service may have reached today’s limit.',
      retry: 'Try again',
    },
  },
};

/** El español es obligatorio en los datos; el inglés, opcional. */
export const textIn = (t: LocalizedText, locale: Locale): string =>
  locale === 'en' ? (t.en ?? t.es) : t.es;

/** Idioma en el que está escrito de verdad un texto (atributo `lang` para lectores). */
export const langOf = (t: LocalizedText, locale: Locale): Locale =>
  locale === 'en' && t.en !== undefined ? 'en' : 'es';

const KEY = 'myzum:lang';

/** El idioma elegido antes o, si no hay, el del navegador: español salvo que pida otro. */
export function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {
    // Almacenamiento bloqueado: se usa el idioma del navegador.
  }
  return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
}

export function saveLocale(locale: Locale): void {
  try {
    localStorage.setItem(KEY, locale);
  } catch {
    // Sin almacenamiento, la elección dura lo que la visita.
  }
}
