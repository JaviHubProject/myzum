import type { AgentRole, Locale, LocalizedText, VisitorMode } from '@myzum/shared';

interface Strings {
  projects: string;
  skip: string;
  pageOf: (name: string) => string;
  mode: Record<VisitorMode, string>;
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
