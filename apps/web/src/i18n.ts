import type { SignalCategory, SignalOutcome } from '@myzum/engine';
import type {
  AgentRole,
  CrewDoing,
  CrewState,
  Stage,
  Locale,
  LocalizedText,
  PageLinkKind,
  ProjectLinkKind,
} from '@myzum/shared';
import type { LinkState } from './live.ts';
import type { Look } from './modes.ts';
import type { AgentState } from '@myzum/engine';
import type { Scenario } from '@myzum/simulator';
import type { Health } from './activity.ts';
import type { View } from './header.ts';

interface Strings {
  /** El camino de cada cambio por las salas (ADR 0048). */
  flow: {
    title: string;
    change: string;
    steps: Record<Stage | SignalCategory, string>;
    outcomes: Record<SignalOutcome, string>;
  };
  /** Los agentes de IA de verdad (ADR 0045). */
  crew: {
    title: string;
    doing: Record<CrewDoing, string>;
    states: Record<Exclude<CrewState, 'working'>, string>;
  };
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
  visitModeOf: (building: string) => string;
  lookName: Record<Look, string>;
  /** Qué se ve sin código. */
  mode: Record<Exclude<Look, 'live'> | 'mixed', string>;
  /** Simulación elegida por quien mira y que podría ver lo real. */
  simView: string;
  /** Eventos reales, con un código (ADR 0035). */
  live: Record<'full' | 'safe' | Exclude<LinkState, 'live'>, string> &
    Record<
      | 'badge'
      | 'quiet'
      | 'empty'
      | 'haveCode'
      | 'title'
      | 'text'
      | 'label'
      | 'wrong'
      | 'failed'
      | 'go'
      | 'cancel',
      string
    >;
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
  /** Actividad inventada del modo simulación. */
  sim: {
    title: string;
    badge: string;
    /** Detrás de cómo va un edificio, cuando lo que cuenta es inventado. */
    made: string;
    empty: string;
    provoke: string;
    actions: Record<Exclude<Scenario, 'flaky'>, string>;
    health: Record<Health, string>;
    /** Registro y bocadillos, por `categoría.resultado`. */
    log: Record<string, string>;
    say: Record<string, string>;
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
    /** Quien mira, dentro de la oficina. */
    you: string;
    failed: string;
    asText: string;
  };
  roles: Record<AgentRole, string>;
  commonRoom: string;
  emptyRoom: string;
  noOffice: string;
  noProjects: string;
  otherLanguage: string;
  /** El proyector del centro. */
  cv: {
    open: string;
    close: string;
    download: string;
    of: (name: string) => string;
    zoom: string;
    sheet: (page: number, name: string) => string;
    now: string;
    experience: string;
    education: string;
    skills: string;
  };
  /** La portada de la plataforma. */
  home: {
    title: string;
    text: string;
    signIn: string;
    privacy: string;
    closed: string;
    notInvited: string;
    full: string;
    blocked: string;
    moderate: string;
    failed: string;
    hello: (login: string) => string;
    ready: string;
    noCity: string;
    myCity: string;
    edit: string;
    create: string;
    signOut: string;
    stillIn: string;
  };
  explore: string;
  footer: Record<'save' | 'saved' | 'report' | 'explore' | 'privacy', string>;
  missing: { title: string; text: string };
  error: { title: string; text: string; retry: string };
  /** Al volver de instalar la App: el editor de verdad está en la otra pestaña. */
  connected: { title: string; text: string; here: string };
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
    visitMode: 'Qué actividad quieres ver',
    visitModeOf: (building) => `Qué actividad quieres ver en ${building}`,
    lookName: { live: 'Real', calm: 'En calma', sim: 'Simulado' },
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
    sim: {
      title: 'Actividad',
      badge: 'Inventada',
      made: 'simulado',
      empty: 'Todo tranquilo por ahora.',
      provoke: 'Provoca algo',
      actions: {
        ship: 'Subir un cambio',
        broken: 'Romper los tests',
        alert: 'Lanzar una alerta',
        release: 'Publicar una versión',
      },
      health: { ok: 'En verde', running: 'En marcha', fail: 'Con problemas' },
      log: {
        'build.running': 'Build en marcha',
        'build.ok': 'Build terminado',
        'build.fail': 'Build roto',
        'test.running': 'Tests en marcha',
        'test.ok': 'Tests en verde',
        'test.fail': 'Tests en rojo',
        'deploy.running': 'Despliegue en marcha',
        'deploy.ok': 'Desplegado',
        'deploy.fail': 'Despliegue fallido',
        'release.ok': 'Versión publicada',
        'security.fail': 'Alerta de seguridad',
        'security.ok': 'Alerta cerrada',
      },
      say: {
        'build.running': 'Compilo el cambio',
        'test.running': 'Paso los tests',
        'test.ok': 'Todo en verde',
        'test.fail': 'Esto no pasa, lo miro',
        'deploy.running': 'Lo subo a producción',
        'deploy.ok': 'Ya está fuera',
        'release.ok': '¡Versión nueva!',
        'security.fail': 'Dependencia vulnerable',
        'security.ok': 'Parcheado',
      },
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
        seated: 'Trabajando en su mesa',
        resting: 'Descansando',
        walking: 'De paseo por la oficina',
        running: 'Con prisa',
        interacting: 'Preparando un café',
        emote: 'Celebrando algo',
        idle: 'Estirando las piernas',
      },
      you: 'Tú, de visita',
      failed: 'No se ha podido abrir la oficina en 3D.',
      asText: 'Verla en texto',
    },
    mode: {
      calm: 'Ciudad en calma: aquí no se enseña actividad.',
      sim: 'Modo simulación: la actividad es inventada y no sale ningún dato real.',
      mixed: 'Cada edificio va a su modo. Lo simulado lo dice siempre.',
    },
    simView: 'Modo simulación: la actividad que ves es inventada.',
    flow: {
      title: 'Por dónde va cada cambio',
      change: 'Un cambio en el código',
      steps: {
        build: 'Construir',
        test: 'Pruebas',
        scan: 'Análisis de seguridad',
        deploy: 'Desplegar',
        docs: 'Documentación',
        upkeep: 'Mantenimiento',
        release: 'Versión nueva',
        security: 'Seguridad',
        work: 'Trabajo',
      },
      outcomes: { running: 'en marcha', ok: 'bien', fail: 'ha fallado' },
    },
    crew: {
      title: 'Agentes de IA, ahora',
      doing: {
        thinking: 'Pensando',
        reading: 'Leyendo el código',
        writing: 'Escribiendo código',
        running: 'Ejecutando y probando',
        searching: 'Buscando información',
        delegating: 'Repartiendo trabajo',
      },
      states: {
        waiting: 'Espera un permiso',
        trouble: 'Atascado con un problema',
        done: 'Ha terminado',
      },
    },
    live: {
      full: 'En directo: lo que pasa de verdad en sus repositorios.',
      safe: 'En directo y resumido: cosas reales, sin detalles y con unos minutos de retraso.',
      connecting: 'Conectando con el directo…',
      waiting: 'Se ha cortado el directo. Volviendo a conectar…',
      refused: 'Ese código ya no vale. Pide otro a quien te lo dio.',
      badge: 'Real',
      quiet: 'Sin noticias todavía',
      empty: 'Aún no ha pasado nada. En cuanto pase, saldrá aquí.',
      haveCode: 'Tengo un código',
      title: 'Ver lo que pasa de verdad',
      text: 'Pega el enlace o el código que te han dado. Sin él, la actividad que se ve es inventada.',
      label: 'Enlace o código',
      wrong: 'Eso no parece un código de Myzum. Cópialo entero.',
      failed: 'No se ha podido comprobar. Prueba otra vez.',
      go: 'Ver en directo',
      cancel: 'Cancelar',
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
    cv: {
      open: 'Ver mi CV',
      close: 'Cerrar',
      download: 'Descargar PDF',
      of: (name) => `CV de ${name}`,
      zoom: 'Pulsa la hoja para ampliarla.',
      sheet: (page, name) =>
        `Página ${page} del CV de ${name}. El texto está en el PDF descargable.`,
      now: 'hoy',
      experience: 'Experiencia',
      education: 'Formación',
      skills: 'Habilidades',
    },
    home: {
      title: 'Tu trabajo, en una ciudad que se puede visitar',
      text: 'Cada proyecto es una torre y, dentro, una oficina con los agentes que lo hacen. Tú decides qué se enseña y compartes un enlace.',
      signIn: 'Entrar con GitHub',
      privacy:
        'De GitHub solo guardamos tu nombre de usuario y su número. Ni tu correo ni tu código.',
      closed: 'En esta instancia no se puede entrar.',
      notInvited: 'De momento solo se entra con invitación, y esta cuenta de GitHub no la tiene.',
      full: 'Ahora mismo no caben más cuentas en esta instancia.',
      blocked:
        'Quien lleva esta web ha retirado tu ciudad y no la ve nadie. Puedes editarla, llevarte una copia o borrar tu cuenta.',
      moderate: 'Moderar',
      failed: 'No se ha podido entrar con GitHub. Vuelve a intentarlo.',
      hello: (login) => `Hola, ${login}`,
      ready: 'Tu ciudad está publicada.',
      noCity: 'Todavía no tienes una ciudad.',
      myCity: 'Ver mi ciudad',
      edit: 'Editar mi ciudad',
      create: 'Crear mi ciudad',
      signOut: 'Salir',
      stillIn: 'No se ha podido cerrar la sesión. Vuelve a intentarlo.',
    },
    explore: 'Myzum: explorar otras ciudades',
    footer: {
      save: 'Guardar en favoritas',
      saved: 'En tus favoritas',
      report: 'Denunciar esta página',
      explore: 'Explorar ciudades',
      privacy: 'Privacidad',
    },
    missing: {
      title: 'Aquí no hay ninguna página',
      text: 'Comprueba que la dirección está bien escrita.',
    },
    error: {
      title: 'No se ha podido cargar la página',
      text: 'Puede ser tu conexión o que el servicio esté al límite de hoy.',
      retry: 'Volver a intentarlo',
    },
    connected: {
      title: 'GitHub ya está conectado',
      text: 'Cierra esta pestaña y vuelve a la de tu ciudad: allí sigue todo como lo dejaste. No olvides guardar.',
      here: 'Ya no la tengo: abrir el editor aquí',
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
    visitMode: 'What activity you want to see',
    visitModeOf: (building) => `What activity you want to see in ${building}`,
    lookName: { live: 'Real', calm: 'Quiet', sim: 'Simulated' },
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
    sim: {
      title: 'Activity',
      badge: 'Made up',
      made: 'simulated',
      empty: 'All quiet for now.',
      provoke: 'Make something happen',
      actions: {
        ship: 'Push a change',
        broken: 'Break the tests',
        alert: 'Raise an alert',
        release: 'Publish a release',
      },
      health: { ok: 'All green', running: 'Running', fail: 'In trouble' },
      log: {
        'build.running': 'Build running',
        'build.ok': 'Build finished',
        'build.fail': 'Build broken',
        'test.running': 'Tests running',
        'test.ok': 'Tests green',
        'test.fail': 'Tests red',
        'deploy.running': 'Deploy running',
        'deploy.ok': 'Deployed',
        'deploy.fail': 'Deploy failed',
        'release.ok': 'Release published',
        'security.fail': 'Security alert',
        'security.ok': 'Alert closed',
      },
      say: {
        'build.running': 'Building the change',
        'test.running': 'Running the tests',
        'test.ok': 'All green',
        'test.fail': 'This fails, on it',
        'deploy.running': 'Shipping it',
        'deploy.ok': 'It is live',
        'release.ok': 'New release!',
        'security.fail': 'Vulnerable dependency',
        'security.ok': 'Patched',
      },
    },
    office: {
      scene: (project) => `${project} office in 3D`,
      back: { city: 'Back to the city', cards: 'Back to the cards' },
      whole: 'See the whole office',
      loading: 'Setting up the office…',
      tip: 'Drag to turn. Scroll or pinch to get closer.',
      ambient: 'The agents are idling. What they do does not reflect the repository yet.',
      doing: {
        seated: 'Working at their desk',
        resting: 'Taking a break',
        walking: 'Walking around the office',
        running: 'In a hurry',
        interacting: 'Making coffee',
        emote: 'Celebrating something',
        idle: 'Stretching their legs',
      },
      you: 'You, visiting',
      failed: 'The 3D office could not be opened.',
      asText: 'See it as text',
    },
    mode: {
      calm: 'Quiet city: no activity is shown here.',
      sim: 'Simulation mode: the activity is made up and no real data is sent.',
      mixed: 'Each building has its own mode. Simulated ones always say so.',
    },
    simView: 'Simulation mode: the activity you see is made up.',
    flow: {
      title: 'Where each change is',
      change: 'A change in the code',
      steps: {
        build: 'Build',
        test: 'Tests',
        scan: 'Security scan',
        deploy: 'Deploy',
        docs: 'Documentation',
        upkeep: 'Upkeep',
        release: 'New version',
        security: 'Security',
        work: 'Work',
      },
      outcomes: { running: 'running', ok: 'passed', fail: 'failed' },
    },
    crew: {
      title: 'AI agents, now',
      doing: {
        thinking: 'Thinking',
        reading: 'Reading the code',
        writing: 'Writing code',
        running: 'Running and testing',
        searching: 'Looking things up',
        delegating: 'Handing out work',
      },
      states: {
        waiting: 'Waiting for permission',
        trouble: 'Stuck on a problem',
        done: 'Finished',
      },
    },
    live: {
      full: 'Live: what is really going on in their repositories.',
      safe: 'Live, in brief: real things, without details and a few minutes late.',
      connecting: 'Connecting…',
      waiting: 'The live view was cut off. Connecting again…',
      refused: 'That code no longer works. Ask for another one.',
      badge: 'Real',
      quiet: 'No news yet',
      empty: 'Nothing has happened yet. It will show up here as soon as it does.',
      haveCode: 'I have a code',
      title: 'See what is really going on',
      text: 'Paste the link or the code you were given. Without it, the activity you see is made up.',
      label: 'Link or code',
      wrong: 'That does not look like a Myzum code. Copy all of it.',
      failed: 'It could not be checked. Try again.',
      go: 'Watch live',
      cancel: 'Cancel',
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
    cv: {
      open: 'See my CV',
      close: 'Close',
      download: 'Download PDF',
      of: (name) => `${name}’s CV`,
      zoom: 'Tap the page to zoom in.',
      sheet: (page, name) =>
        `Page ${page} of ${name}’s CV. Its text is in the PDF you can download.`,
      now: 'today',
      experience: 'Experience',
      education: 'Education',
      skills: 'Skills',
    },
    home: {
      title: 'Your work, in a city people can visit',
      text: 'Every project is a tower and, inside it, an office with the agents that build it. You decide what is shown and share a link.',
      signIn: 'Sign in with GitHub',
      privacy:
        'From GitHub we only keep your username and its number. Not your email, not your code.',
      closed: 'You cannot sign in to this instance.',
      notInvited: 'Sign in is by invitation for now, and this GitHub account does not have one.',
      full: 'There is no room for more accounts on this instance right now.',
      blocked:
        'Whoever runs this site has removed your city and nobody can see it. You can edit it, take a copy or delete your account.',
      moderate: 'Moderate',
      failed: 'We could not sign you in with GitHub. Please try again.',
      hello: (login) => `Hello, ${login}`,
      ready: 'Your city is published.',
      noCity: 'You do not have a city yet.',
      myCity: 'See my city',
      edit: 'Edit my city',
      create: 'Create my city',
      signOut: 'Sign out',
      stillIn: 'We could not sign you out. Please try again.',
    },
    explore: 'Myzum: explore other cities',
    footer: {
      save: 'Add to favourites',
      saved: 'In your favourites',
      report: 'Report this page',
      explore: 'Explore cities',
      privacy: 'Privacy',
    },
    missing: {
      title: 'There is no page here',
      text: 'Check that the address is spelled correctly.',
    },
    error: {
      title: 'The page could not be loaded',
      text: 'It may be your connection, or the service may have reached today’s limit.',
      retry: 'Try again',
    },
    connected: {
      title: 'GitHub is connected',
      text: 'Close this tab and go back to the one with your city: everything is as you left it. Remember to save.',
      here: 'I no longer have it: open the editor here',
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
