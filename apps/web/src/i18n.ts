import type { AgentRole, Locale, LocalizedText, VisitorMode } from '@myzum/shared';
import type { View } from './header.ts';

interface Strings {
  projects: string;
  skip: string;
  pageOf: (name: string) => string;
  view: string;
  views: Record<View, string>;
  visitMode: string;
  modeName: Record<VisitorMode, string>;
  /** Qué enseña cada modo. */
  mode: Record<VisitorMode, string>;
  size: (rooms: number, agents: number) => string;
  tip: string;
  tipOne: string;
  pause: string;
  resume: string;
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
    view: 'Vista',
    views: { cards: 'Tarjetas', text: 'Texto' },
    visitMode: 'Cuánto detalle quieres ver',
    modeName: { full: 'Completo', safe: 'Seguro', sim: 'Simulación' },
    size: (rooms, agents) =>
      `${rooms} ${rooms === 1 ? 'sala' : 'salas'}, ${agents} ${agents === 1 ? 'agente' : 'agentes'}`,
    tip: 'Arrastra para girar o inclinar. Pulsa la tarjeta de delante para abrirla.',
    tipOne: 'Pulsa la tarjeta para abrirla.',
    pause: 'Parar el giro',
    resume: 'Volver a girar',
    mode: {
      full: 'Modo completo: ves lo que su dueño ha decidido enseñar.',
      safe: 'Modo seguro: no se enseñan autores, ramas ni alertas.',
      sim: 'Modo simulación: la actividad es inventada y no sale ningún dato real.',
    },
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
    view: 'View',
    views: { cards: 'Cards', text: 'Text' },
    visitMode: 'How much detail you want to see',
    modeName: { full: 'Full', safe: 'Safe', sim: 'Simulation' },
    size: (rooms, agents) =>
      `${rooms} ${rooms === 1 ? 'room' : 'rooms'}, ${agents} ${agents === 1 ? 'agent' : 'agents'}`,
    tip: 'Drag to spin or tilt. Press the front card to open it.',
    tipOne: 'Press the card to open it.',
    pause: 'Stop spinning',
    resume: 'Spin again',
    mode: {
      full: 'Full mode: you see what the owner chose to show.',
      safe: 'Safe mode: no authors, branches or alerts are shown.',
      sim: 'Simulation mode: the activity is made up and no real data is sent.',
    },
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
