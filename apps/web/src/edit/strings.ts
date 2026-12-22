import type {
  AgentLook,
  AgentRole,
  CityTime,
  Locale,
  RoomKind,
  TowerShape,
  VisitorMode,
} from '@myzum/shared';

export interface EditStrings {
  title: string;
  tabs: { buildings: string; city: string; cv: string; more: string };
  projectTabs: { look: string; people: string; facts: string };
  save: string;
  saving: string;
  saved: string;
  unsaved: string;
  undo: string;
  see: string;
  leave: string;
  localNote: string;
  publish: {
    button: string;
    title: string;
    hint: string;
    contacts: string;
    pdf: Record<'none' | 'read' | 'blind', string>;
    go: string;
    cancel: string;
    working: string;
    done: string;
    failed: string;
    same: string;
  };
  fail: Record<'invalid' | 'slug_unavailable' | 'stale' | 'signed_out' | 'error', string>;
  reload: string;
  loadFailed: string;
  signIn: string;
  no3d: string;
  issue: { missing: string; long: string; wrong: string };
  english: string;
  optional: string;
  automatic: string;
  own: string;
  up: string;
  down: string;
  remove: string;
  add: string;
  back: string;
  buildings: {
    hint: string;
    add: string;
    fresh: string;
    hidden: string;
    held: string;
    edit: (name: string) => string;
    full: string;
  };
  look: {
    shape: string;
    shapes: Record<TowerShape, string>;
    color: string;
    trim: string;
    reset: string;
  };
  people: {
    hint: string;
    add: string;
    fresh: string;
    name: string;
    look: string;
    looks: Record<AgentLook, string>;
    byRole: string;
    role: string;
    roles: Record<AgentRole, string>;
    room: string;
    drop: string;
    rooms: string;
    addRoom: string;
    roomKind: string;
    kinds: Record<RoomKind, string>;
    lastRoom: string;
    noOffice: string;
  };
  facts: {
    name: string;
    summary: string;
    stack: string;
    stackHint: string;
    links: string;
    visible: string;
    visibleHint: string;
    drop: string;
    sure: (name: string) => string;
  };
  city: {
    mode: string;
    modes: Record<VisitorMode, [string, string]>;
    notYet: string;
    time: string;
    times: Record<CityTime, string>;
    palette: string;
    from: string;
    to: string;
    accent: string;
    title: string;
    tagline: string;
    owner: string;
    slug: string;
    slugHint: string;
    links: string;
  };
  cv: {
    file: string;
    fileHint: string;
    pick: string;
    change: string;
    drop: string;
    has: (pages: number) => string;
    contacts: string;
    refused: string;
    sending: string;
    written: string;
    writtenHint: string;
    headline: string;
    about: string;
    experience: string;
    role: string;
    place: string;
    start: string;
    end: string;
    endHint: string;
    text: string;
    education: string;
    studied: string;
    year: string;
    skills: string;
    skillsHint: string;
  };
  more: {
    copy: string;
    copyHint: string;
    download: string;
    upload: string;
    badFile: string;
    account: string;
    accountHint: (login: string) => string;
    accountDrop: string;
    accountFailed: string;
  };
}

const es: EditStrings = {
  title: 'Editar mi ciudad',
  tabs: { buildings: 'Edificios', city: 'Ciudad', cv: 'CV', more: 'Copia' },
  projectTabs: { look: 'Edificio', people: 'Personajes', facts: 'Datos' },
  save: 'Guardar',
  saving: 'Guardando…',
  saved: 'Todo guardado',
  unsaved: 'Hay cambios sin guardar',
  undo: 'Deshacer',
  see: 'Ver mi ciudad',
  leave: 'Hay cambios sin guardar.',
  localNote: 'Guardado en tu equipo. Falta publicarlo para que se vea en tu web.',
  publish: {
    button: 'Publicar',
    title: '¿Publicar esto en internet?',
    hint: 'Es todo lo que cualquiera podrá leer, también el texto de tu CV en PDF.',
    contacts:
      'Aquí hay un correo o un teléfono. Lo verá cualquiera y, una vez descargado, no se puede retirar.',
    pdf: {
      none: 'No lleva CV en PDF.',
      read: 'Lleva tu CV en PDF, para leerlo y descargarlo.',
      blind:
        'Lleva tu CV en PDF, pero no se le puede leer el texto: revisa tú que no enseñe nada privado.',
    },
    go: 'Publicar en internet',
    cancel: 'Todavía no',
    working: 'Publicando… tarda un minuto.',
    done: 'Publicado. Ya se ve en tu web.',
    failed: 'No se ha podido confirmar la publicación. Prueba otra vez.',
    same: 'Tu web ya está al día.',
  },
  fail: {
    invalid: 'Hay algo que corregir antes de guardar.',
    slug_unavailable: 'Esa dirección ya está cogida. Prueba con otra.',
    stale: 'Tu ciudad ha cambiado desde que abriste esta página. Descarga una copia y recarga.',
    signed_out: 'Tu sesión ha caducado. Descarga una copia, entra otra vez y súbela.',
    error: 'No se ha podido guardar. Tus cambios siguen aquí: prueba otra vez.',
  },
  reload: 'Recargar',
  loadFailed: 'No se ha podido abrir tu ciudad.',
  signIn: 'Entra para editar tu ciudad.',
  no3d: 'Este navegador no puede mostrar la ciudad en 3D, pero puedes editarla igual.',
  issue: { missing: 'Falta por rellenar.', long: 'Es demasiado largo.', wrong: 'No es válido.' },
  english: 'en inglés',
  optional: 'opcional',
  automatic: 'Automático',
  own: 'Otro color',
  up: 'Subir',
  down: 'Bajar',
  remove: 'Quitar',
  add: 'Añadir',
  back: 'Todos los edificios',
  buildings: {
    hint: 'Pulsa un edificio, aquí o en la ciudad, para cambiarlo.',
    add: 'Añadir edificio',
    fresh: 'Proyecto nuevo',
    hidden: 'Oculto',
    held: 'No se publica: su repositorio es privado',
    edit: (name) => `Editar ${name}`,
    full: 'Has llegado al máximo de edificios.',
  },
  look: {
    shape: 'Forma',
    shapes: {
      spire: 'Aguja',
      prow: 'Proa',
      antenna: 'Antena',
      terrace: 'Terraza',
      sail: 'Vela',
      pineapple: 'Piña',
    },
    color: 'Fachada',
    trim: 'Remates',
    reset: 'Volver al aspecto de serie',
  },
  people: {
    hint: 'Pulsa un personaje, aquí o en la oficina, para cambiarlo.',
    add: 'Añadir personaje',
    fresh: 'Nuevo',
    name: 'Nombre',
    look: 'Personaje',
    looks: {
      'woman-1': 'Mujer 1',
      'woman-2': 'Mujer 2',
      'man-1': 'Hombre 1',
      'man-2': 'Hombre 2',
      worker: 'Operario',
      robot: 'Robot',
    },
    byRole: 'Según su papel',
    role: 'Papel',
    roles: {
      frontend: 'Interfaz',
      backend: 'Servidor',
      data: 'Datos',
      devops: 'CI/CD',
      security: 'Seguridad',
      observability: 'Observabilidad',
    },
    room: 'Sala',
    drop: 'Quitar personaje',
    rooms: 'Salas',
    addRoom: 'Añadir sala',
    roomKind: 'Tipo',
    kinds: {
      frontend: 'Interfaz',
      backend: 'Servidor',
      database: 'Datos',
      auth: 'Acceso y secretos',
      cicd: 'CI/CD',
      security: 'Seguridad',
      kitchen: 'Cocina',
      reception: 'Recepción',
    },
    lastRoom: 'Tiene que quedar al menos una sala.',
    noOffice: 'Este tipo de oficina todavía no está construido.',
  },
  facts: {
    name: 'Nombre',
    summary: 'Qué es',
    stack: 'Tecnologías',
    stackHint: 'Separadas por comas, ocho como mucho.',
    links: 'Enlaces',
    visible: 'Se ve en tu ciudad',
    visibleHint: 'Si lo quitas, solo lo ves tú aquí.',
    drop: 'Quitar edificio',
    sure: (name) => `Pulsa otra vez para quitar ${name}`,
  },
  city: {
    mode: 'Cómo te ven',
    modes: {
      full: ['Completo', 'Lo que tú decidas enseñar de GitHub.'],
      safe: ['Seguro', 'Sin autores, ramas ni alertas.'],
      sim: ['Simulación', 'Actividad inventada; no sale ningún dato real.'],
    },
    notYet:
      'GitHub todavía no está conectado: en Completo y en Seguro, de momento, la ciudad está en calma.',
    time: 'Hora del día',
    times: { night: 'Noche', dusk: 'Atardecer', day: 'Día' },
    palette: 'Colores',
    from: 'Fondo',
    to: 'Fondo, abajo',
    accent: 'Detalles',
    title: 'Título',
    tagline: 'Frase',
    owner: 'Tu nombre',
    slug: 'Dirección',
    slugHint: 'Minúsculas, números y guiones. Si la cambias, los enlaces antiguos dejan de ir.',
    links: 'Tus enlaces',
  },
  cv: {
    file: 'Tu CV en PDF',
    fileHint:
      'Es lo que gira en el proyector, y cualquiera podrá leerlo y descargarlo. Hasta 4 páginas y 3 MB.',
    pick: 'Subir PDF',
    change: 'Cambiar PDF',
    drop: 'Quitar PDF',
    has: (pages) => (pages === 1 ? 'Subido, 1 página.' : `Subido, ${pages} páginas.`),
    contacts:
      'Tu CV lleva un correo o un teléfono, y lo verá cualquiera. Una vez descargado no se puede retirar.',
    refused: 'No se ha podido subir',
    sending: 'Preparando el PDF…',
    written: 'CV escrito',
    writtenHint: 'Sale en el modo Texto y, si no hay PDF, también en el proyector.',
    headline: 'A qué te dedicas',
    about: 'Sobre ti',
    experience: 'Experiencia',
    role: 'Puesto',
    place: 'Dónde',
    start: 'Desde',
    end: 'Hasta',
    endHint: 'Vacío si sigues ahí. AAAA o AAAA-MM.',
    text: 'Qué has hecho',
    education: 'Estudios',
    studied: 'Título',
    year: 'Año',
    skills: 'Habilidades',
    skillsHint: 'Separadas por comas.',
  },
  more: {
    copy: 'Copia de tu ciudad',
    copyHint: 'Un archivo con todo menos el PDF. Sirve para guardarla o llevarla a otro Myzum.',
    download: 'Descargar copia',
    upload: 'Cargar copia',
    badFile: 'Ese archivo no es una copia de Myzum que se pueda abrir.',
    account: 'Borrar tu cuenta',
    accountHint: (login) =>
      `Se borran tu ciudad y tu cuenta, y no se puede deshacer. Escribe ${login} para confirmarlo.`,
    accountDrop: 'Borrar todo',
    accountFailed: 'No se ha podido borrar. Prueba otra vez.',
  },
};

const en: EditStrings = {
  title: 'Edit my city',
  tabs: { buildings: 'Buildings', city: 'City', cv: 'CV', more: 'Backup' },
  projectTabs: { look: 'Building', people: 'Characters', facts: 'Details' },
  save: 'Save',
  saving: 'Saving…',
  saved: 'All saved',
  unsaved: 'You have unsaved changes',
  undo: 'Undo',
  see: 'See my city',
  leave: 'You have unsaved changes.',
  localNote: 'Saved on your computer. Publish it to update your site.',
  publish: {
    button: 'Publish',
    title: 'Publish this on the internet?',
    hint: 'This is everything anyone will be able to read, including the text of your PDF CV.',
    contacts:
      'There is an email or a phone number here. Anyone will see it and, once downloaded, it cannot be taken back.',
    pdf: {
      none: 'There is no PDF CV.',
      read: 'It includes your PDF CV, to read and download.',
      blind:
        'It includes your PDF CV, but its text cannot be read: check yourself that it shows nothing private.',
    },
    go: 'Publish on the internet',
    cancel: 'Not yet',
    working: 'Publishing… this takes a minute.',
    done: 'Published. Your site is up to date.',
    failed: 'The publication could not be confirmed. Try again.',
    same: 'Your site is already up to date.',
  },
  fail: {
    invalid: 'Something needs fixing before you can save.',
    slug_unavailable: 'That address is taken. Try another one.',
    stale: 'Your city has changed since you opened this page. Download a backup and reload.',
    signed_out: 'Your session has expired. Download a backup, sign in again and load it.',
    error: 'Could not save. Your changes are still here: try again.',
  },
  reload: 'Reload',
  loadFailed: 'Your city could not be opened.',
  signIn: 'Sign in to edit your city.',
  no3d: 'This browser cannot show the 3D city, but you can still edit it.',
  issue: { missing: 'This is required.', long: 'This is too long.', wrong: 'This is not valid.' },
  english: 'in English',
  optional: 'optional',
  automatic: 'Automatic',
  own: 'Another colour',
  up: 'Move up',
  down: 'Move down',
  remove: 'Remove',
  add: 'Add',
  back: 'All buildings',
  buildings: {
    hint: 'Pick a building, here or in the city, to change it.',
    add: 'Add building',
    fresh: 'New project',
    hidden: 'Hidden',
    held: 'Not published: its repository is private',
    edit: (name) => `Edit ${name}`,
    full: 'You have reached the maximum number of buildings.',
  },
  look: {
    shape: 'Shape',
    shapes: {
      spire: 'Spire',
      prow: 'Prow',
      antenna: 'Antenna',
      terrace: 'Terrace',
      sail: 'Sail',
      pineapple: 'Pineapple',
    },
    color: 'Facade',
    trim: 'Trim',
    reset: 'Back to the default look',
  },
  people: {
    hint: 'Pick a character, here or in the office, to change it.',
    add: 'Add character',
    fresh: 'New',
    name: 'Name',
    look: 'Character',
    looks: {
      'woman-1': 'Woman 1',
      'woman-2': 'Woman 2',
      'man-1': 'Man 1',
      'man-2': 'Man 2',
      worker: 'Worker',
      robot: 'Robot',
    },
    byRole: 'By role',
    role: 'Role',
    roles: {
      frontend: 'Frontend',
      backend: 'Backend',
      data: 'Data',
      devops: 'CI/CD',
      security: 'Security',
      observability: 'Observability',
    },
    room: 'Room',
    drop: 'Remove character',
    rooms: 'Rooms',
    addRoom: 'Add room',
    roomKind: 'Type',
    kinds: {
      frontend: 'Frontend',
      backend: 'Backend',
      database: 'Data',
      auth: 'Access and secrets',
      cicd: 'CI/CD',
      security: 'Security',
      kitchen: 'Kitchen',
      reception: 'Reception',
    },
    lastRoom: 'At least one room has to stay.',
    noOffice: 'This kind of office has not been built yet.',
  },
  facts: {
    name: 'Name',
    summary: 'What it is',
    stack: 'Technologies',
    stackHint: 'Separated by commas, eight at most.',
    links: 'Links',
    visible: 'Shown in your city',
    visibleHint: 'If you turn it off, only you see it, here.',
    drop: 'Remove building',
    sure: (name) => `Press again to remove ${name}`,
  },
  city: {
    mode: 'How others see you',
    modes: {
      full: ['Full', 'Whatever you choose to show from GitHub.'],
      safe: ['Safe', 'No authors, branches or alerts.'],
      sim: ['Simulation', 'Made-up activity; no real data leaves.'],
    },
    notYet: 'GitHub is not connected yet: for now, the city is quiet in Full and Safe.',
    time: 'Time of day',
    times: { night: 'Night', dusk: 'Dusk', day: 'Day' },
    palette: 'Colours',
    from: 'Background',
    to: 'Background, bottom',
    accent: 'Details',
    title: 'Title',
    tagline: 'Tagline',
    owner: 'Your name',
    slug: 'Address',
    slugHint: 'Lowercase letters, numbers and hyphens. Old links stop working if you change it.',
    links: 'Your links',
  },
  cv: {
    file: 'Your CV as a PDF',
    fileHint:
      'This is what spins in the projector, and anyone can read and download it. Up to 4 pages and 3 MB.',
    pick: 'Upload PDF',
    change: 'Replace PDF',
    drop: 'Remove PDF',
    has: (pages) => (pages === 1 ? 'Uploaded, 1 page.' : `Uploaded, ${pages} pages.`),
    contacts:
      'Your CV has an email or a phone number, and anyone will see it. Once downloaded, it cannot be taken back.',
    refused: 'Could not upload it',
    sending: 'Preparing the PDF…',
    written: 'Written CV',
    writtenHint: 'Shown in Text mode and, without a PDF, in the projector too.',
    headline: 'What you do',
    about: 'About you',
    experience: 'Experience',
    role: 'Position',
    place: 'Where',
    start: 'From',
    end: 'To',
    endHint: 'Empty if you are still there. YYYY or YYYY-MM.',
    text: 'What you did',
    education: 'Education',
    studied: 'Degree',
    year: 'Year',
    skills: 'Skills',
    skillsHint: 'Separated by commas.',
  },
  more: {
    copy: 'Backup of your city',
    copyHint: 'A file with everything except the PDF. Keep it, or take it to another Myzum.',
    download: 'Download backup',
    upload: 'Load backup',
    badFile: 'That file is not a Myzum backup that can be opened.',
    account: 'Delete your account',
    accountHint: (login) =>
      `This deletes your city and your account, and cannot be undone. Type ${login} to confirm.`,
    accountDrop: 'Delete everything',
    accountFailed: 'Could not delete it. Try again.',
  },
};

export const EDIT: Record<Locale, EditStrings> = { es, en };
