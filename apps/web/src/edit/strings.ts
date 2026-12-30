import type { CrewNames } from './draft.ts';
import type {
  AgentLook,
  AgentRole,
  CityTime,
  InviteMode,
  Locale,
  RoomKind,
  TowerExtra,
  TowerFacade,
  TowerHeight,
  TowerShape,
  ProjectShows,
} from '@myzum/shared';

import type { PdfProblem } from './pdf.ts';

export interface EditStrings {
  title: string;
  tabs: { buildings: string; city: string; cv: string; guests: string; more: string };
  projectTabs: { look: string; people: string; facts: string; github: string };
  guests: {
    hint: string;
    saveFirst: string;
    watch: string;
    ready: string;
    once: (name: string) => string;
    copyLink: string;
    copyCode: string;
    copied: string;
    copyFailed: string;
    create: string;
    who: string;
    whoHint: string;
    sees: string;
    modes: Record<InviteMode, [string, string]>;
    lasts: string;
    days: (n: number) => string;
    go: string;
    needsName: string;
    failed: string;
    tooMany: string;
    active: string;
    none: string;
    loadFailed: string;
    until: (day: string) => string;
    drop: string;
    sure: string;
    dropped: string;
    me: string;
  };
  /** Elegir proyectos de GitHub y verlos construir. */
  pick: {
    title: string;
    hint: string;
    loading: string;
    failed: string;
    signAgain: string;
    again: string;
    none: string;
    all: string;
    go: (n: number) => string;
    tooMany: (room: number) => string;
    others: string;
    othersHint: string;
    add: string;
    addThis: (name: string) => string;
    added: string;
    missing: string;
    missingGo: string;
    blank: string;
    blankHint: string;
    empty: string;
    wait: string;
    reading: string;
    rising: string;
    label: (name: string) => string;
    working: (n: number) => string;
    done: string;
    gone: (name: string) => string;
    connect: string;
    connectHint: (n: number) => string;
    connectGo: string;
    connected: string;
  };
  github: {
    hint: string;
    none: string;
    noApp: string;
    privacy: string;
    loadFailed: string;
    repo: string;
    fill: string;
    fetch: string;
    read: string;
    nothingNew: string;
    unread: string;
    filled: string;
    filledPrivate: string;
    hidden: string;
    nothing: string;
    lost: string;
    isPrivate: string;
    more: string;
    optIn: string;
    optInHint: string;
    shows: string;
    showsHint: string;
    route: string;
    routeHint: string;
    routeDone: string;
    parts: string;
    partsHint: (names: string[]) => string;
    partsDone: string;
    display: Record<
      'branches' | 'commitMessages' | 'authors' | 'securityDetails',
      [string, string]
    >;
    release: string;
    releaseHint: string;
  };
  save: string;
  saving: string;
  saved: string;
  unsaved: string;
  /** Al abrir, si la última vez quedó algo sin guardar. */
  recovered: string;
  undo: string;
  see: string;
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
  loadFailed: string;
  signIn: string;
  no3d: string;
  issue: { missing: string; long: string; wrong: string };
  english: string;
  automatic: string;
  own: string;
  up: string;
  down: string;
  remove: string;
  add: string;
  back: string;
  buildings: {
    hint: string;
    empty: string;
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
    height: string;
    heights: Record<TowerHeight | 'usual', string>;
    facade: string;
    facades: Record<TowerFacade | 'usual', string>;
    extras: string;
    extrasHint: (most: number) => string;
    extraNames: Record<TowerExtra, string>;
    color: string;
    trim: string;
    reset: string;
  };
  shows: {
    title: string;
    city: [string, string];
    options: Record<ProjectShows, [string, string]>;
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
    rooms: (now: number, most: number) => string;
    crew: (n: number) => string;
    dropRoom: string;
    furnish: string;
    addRoom: string;
    ai: string;
    roomKind: string;
    kinds: Record<RoomKind, string>;
    lastRoom: string;
    noOffice: string;
  };
  crew: {
    title: string;
    hint: string;
    hire: string;
    hired: (names: string[]) => string;
    hiredNow: string;
    names: CrewNames;
    saveFirst: string;
    order: string;
    print: string;
    printHint: string;
    connect: string;
    wrong: string;
    connected: string;
    refused: string;
    failed: string;
    key: string;
    drop: string;
    sure: string;
    dropped: string;
    post: string;
    postHint: string;
  };
  furnish: {
    back: string;
    title: (room: string) => string;
    floor: string;
    cellAt: (x: number, z: number) => string;
    doorAt: (x: number, z: number) => string;
    pieceAt: (name: string, x: number, z: number) => string;
    hint: string;
    place: (name: string) => string;
    pickFirst: string;
    full: string;
    refused: Record<'outside' | 'taken' | 'blocks', string>;
    turn: string;
    drop: string;
    reset: string;
    copy: string;
    shelves: string;
    search: string;
    found: (n: number) => string;
    loading: string;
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
    modes: Record<'sim' | 'safe', [string, string]>;
    real: string;
    listed: string;
    listedHint: string;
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
    /** Elegido antes de guardar por primera vez. */
    ready: (pages: number) => string;
    use: string;
    pick: string;
    change: string;
    drop: string;
    has: (pages: number) => string;
    contacts: string;
    refused: string;
    problem: Record<PdfProblem, string>;
    check: string;
    checkHint: string;
    copyable: string;
    noText: string;
    accept: string;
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
    platform: string;
    platformHint: string;
    platformGo: string;
    account: string;
    accountHint: (login: string) => string;
    accountDrop: string;
    accountFailed: string;
  };
}

const es: EditStrings = {
  title: 'Editar mi ciudad',
  tabs: { buildings: 'Edificios', city: 'Ciudad', cv: 'CV', guests: 'Invitados', more: 'Copia' },
  projectTabs: { look: 'Edificio', people: 'Oficina', facts: 'Datos', github: 'GitHub' },
  guests: {
    hint: 'Cualquiera puede ver tu ciudad con su dirección. Lo que pasa de verdad en tus repositorios solo lo ve quien tenga un código tuyo.',
    saveFirst: 'Guarda tu ciudad y podrás invitar.',
    watch: 'Ver mi ciudad en directo',
    ready: 'Código creado',
    once: (name) =>
      `Pásale este enlace a ${name}. Cópialo ahora: por seguridad no se vuelve a enseñar.`,
    copyLink: 'Copiar enlace',
    copyCode: 'Copiar solo el código',
    copied: 'Copiado.',
    copyFailed: 'No se ha podido copiar. Selecciónalo y cópialo a mano.',
    create: 'Invitar a alguien',
    who: 'Para quién es',
    whoHint: 'Solo lo ves tú, para saber cuál anular.',
    sees: 'Qué verá',
    modes: {
      full: ['Con detalle', 'Lo que hayas activado en cada edificio, al momento.'],
      safe: ['Resumido', 'Si algo va bien o mal, sin detalles y con unos minutos de retraso.'],
    },
    lasts: 'Cuánto dura',
    days: (n) => (n === 1 ? '1 día' : `${n} días`),
    go: 'Crear código',
    needsName: 'Escribe para quién es.',
    failed: 'No se ha podido. Prueba otra vez.',
    tooMany: 'Tienes 20 códigos activos, que es el máximo. Anula alguno.',
    active: 'Códigos activos',
    none: 'Ninguno.',
    loadFailed: 'No se han podido cargar. Recarga la página.',
    until: (day) => `hasta el ${day}`,
    drop: 'Anular',
    sure: 'Pulsa otra vez para anularlo',
    dropped: 'Anulado. Quien lo estaba usando ya no ve nada.',
    me: 'Yo',
  },
  pick: {
    title: '¿Qué quieres construir?',
    hint: 'Tus repositorios públicos de GitHub. Marca los que quieras en tu ciudad: cada uno será un edificio.',
    loading: 'Buscando tus proyectos en GitHub…',
    failed:
      'GitHub no nos da tu lista ahora mismo. Vuelve a entrar y la pedimos en tu nombre: no pierdes nada.',
    signAgain: 'Volver a entrar con GitHub',
    again: 'Volver a probar',
    none: 'No hemos encontrado repositorios públicos en tu cuenta de GitHub.',
    all: 'Todos tus repositorios públicos ya tienen edificio.',
    go: (n) => (n ? `Construir ${n === 1 ? 'un edificio' : `${n} edificios`}` : 'Marca alguno'),
    tooMany: (room) => `Como mucho, ${room} a la vez`,
    others: 'Privados y otros conectados',
    othersHint:
      'Solo tú ves esta lista. El edificio no lleva el nombre del repositorio ni sale en tu ciudad hasta que tú quieras.',
    add: 'Añadir',
    addThis: (name) => `Añadir ${name}`,
    added:
      'Añadido. Ponle el nombre que quieras enseñar y revisa el resto. Para que se vea, marca aquí mismo que quieres enseñarlo.',
    missing: '¿No sale el que buscas? Márcalo en GitHub, también si es privado, y aparecerá aquí.',
    missingGo: 'Elegir repositorios en GitHub',
    blank: 'Empezar uno vacío',
    blankHint: '¿Tu proyecto no está en GitHub?',
    empty: 'Añade al menos un proyecto antes de guardar.',
    wait: 'Espera un momento: hay edificios a medio leer.',
    reading: 'Leyendo el proyecto en GitHub…',
    rising: 'Levantando el edificio…',
    label: (name) => `Construyendo ${name}…`,
    working: (n) => (n === 1 ? 'Un edificio en obras…' : `${n} edificios en obras…`),
    gone: (name) => `${name} ya no es público en GitHub.`,
    done: 'Tu ciudad está lista. Pulsa Guardar para publicarla.',
    connect: 'Conéctalos en directo',
    connectHint: (n) =>
      n === 1
        ? 'Falta tu permiso para saber qué pasa en un proyecto. En GitHub saldrá ya marcado.'
        : `Falta tu permiso para saber qué pasa en ${n} proyectos. En GitHub saldrán ya marcados.`,
    connectGo: 'Dar permiso en GitHub',
    connected: 'Conectado. Guarda, y lo que pase en tus proyectos moverá sus oficinas.',
  },
  github: {
    hint: 'Los builds y las alertas de ese repositorio moverán la oficina de este edificio, desde que guardes.',
    none: 'Todavía no has conectado ningún repositorio.',
    noApp: 'En esta instancia no se puede conectar GitHub.',
    privacy: 'Myzum no puede leer tu código: solo se entera de si algo ha ido bien o mal.',
    loadFailed: 'No se han podido cargar tus repositorios. Recarga la página.',
    repo: 'Repositorio',
    fill: 'Rellenar con sus datos de GitHub',
    fetch: 'Traer sus datos de GitHub',
    read: 'Leído. Ya puedes poner sus departamentos reales.',
    nothingNew: 'Leído. Sus carpetas no dicen qué partes tiene.',
    unread:
      'GitHub no ha contestado del todo. Pulsa otra vez: entrarás de nuevo y se leerá con tu cuenta.',
    filled: 'Rellenado con lo que cuenta GitHub. Cambia lo que quieras.',
    filledPrivate:
      'Rellenado. Este repositorio es privado: revisa la descripción y las tecnologías, que las verá cualquiera.',
    hidden:
      'El edificio queda oculto, por si aún cuenta algo de ese repositorio privado. Revísalo en Datos.',
    nothing: 'Ninguno',
    lost: 'Falta el permiso en GitHub',
    isPrivate: 'privado',
    more: 'Añadir o quitar repositorios en GitHub',
    optIn: 'Enseñar este edificio aunque su repositorio sea privado',
    optInHint:
      'Sin marcarlo, el edificio no sale en tu ciudad. El nombre del repositorio no se enseña nunca.',
    shows: 'Qué ve quien tiene un código con detalle',
    showsHint: 'Si no marcas nada, solo verá si algo va bien o mal.',
    route: 'Enseñar el recorrido de cada cambio',
    routeHint:
      'Enseña ramas, workflows, mensajes y quién ha hecho cada cambio, también de los últimos ya pasados. Los análisis de seguridad y los trabajos de cada workflow se deciden aparte, abajo.',
    routeDone:
      'Se verá qué cambio es, sus pasos y en qué sala está cada uno. Guarda para que cuente.',
    parts: 'Poner sus departamentos reales',
    partsHint: (names) =>
      `Según sus carpetas y automatismos: ${names.join(', ')}. Cambia las salas de ahora; Deshacer las devuelve.`,
    partsDone: 'La oficina ya tiene los departamentos de este repositorio.',
    display: {
      branches: ['Ramas y workflows', 'Por ejemplo, «main» y «CI».'],
      commitMessages: ['Mensajes de commit', 'Solo la primera línea.'],
      authors: ['Quién lo ha hecho', 'Su nombre de usuario de GitHub.'],
      securityDetails: [
        'Alertas de seguridad',
        'Que hay una alerta y lo grave que es, y cómo van los análisis, como CodeQL. Con los workflows, también los trabajos de cada uno. Nunca qué han encontrado.',
      ],
    },
    release: 'Workflow que publica versiones',
    releaseHint:
      'Su nombre tal como sale en GitHub. Cuando acabe bien, la oficina lo celebrará como una versión.',
  },
  save: 'Guardar',
  saving: 'Guardando…',
  saved: 'Todo guardado',
  unsaved: 'Hay cambios sin guardar',
  recovered: 'Aquí sigue lo que dejaste sin guardar.',
  undo: 'Deshacer',
  see: 'Ver mi ciudad',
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
  loadFailed: 'No se ha podido abrir tu ciudad.',
  signIn: 'Entra para editar tu ciudad.',
  no3d: 'Este navegador no puede mostrar la ciudad en 3D, pero puedes editarla igual.',
  issue: { missing: 'Falta por rellenar.', long: 'Es demasiado largo.', wrong: 'No es válido.' },
  english: 'en inglés',
  automatic: 'Automático',
  own: 'Otro color',
  up: 'Subir',
  down: 'Bajar',
  remove: 'Quitar',
  add: 'Añadir',
  back: 'Todos los edificios',
  buildings: {
    hint: 'Pulsa un edificio, aquí o en la ciudad, para cambiarlo.',
    add: 'Añadir proyecto',
    empty: 'Tu ciudad está esperando su primer edificio.',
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
      twist: 'Torsión',
      drum: 'Tambor',
      steps: 'Escalones',
      clock: 'Reloj',
      helipad: 'Helipuerto',
      crystal: 'Cristal',
      greenhouse: 'Invernadero',
      stack: 'Bloques',
    },
    height: 'Altura',
    heights: { low: 'Baja', usual: 'La de su forma', tall: 'Alta' },
    facade: 'Ventanas',
    facades: { usual: 'Las de su forma', grid: 'Cuadrícula', bands: 'Franjas', fins: 'Lamas' },
    extras: 'Accesorios',
    extrasHint: (most) => `Combina hasta ${most}. Valen para cualquier forma.`,
    extraNames: {
      garden: 'Jardín',
      fountain: 'Fuente',
      flags: 'Banderas',
      cafe: 'Terraza de bar',
      sign: 'Rótulo de neón',
      screen: 'Pantalla gigante',
      vines: 'Enredadera',
      lights: 'Aristas de luz',
      rings: 'Aros de luz',
      solar: 'Placas solares',
      balloon: 'Globo',
      beams: 'Focos al cielo',
    },
    color: 'Fachada',
    trim: 'Remates',
    reset: 'Volver al aspecto de serie',
  },
  shows: {
    title: 'Qué se ve dentro',
    city: ['Como la ciudad', 'Lo real con un código tuyo; sin él, lo que elijas en Ciudad.'],
    options: {
      real: ['Real', 'Lo que pasa de verdad, a quien tenga un código tuyo. A los demás, en calma.'],
      sim: [
        'Simulado',
        'Actividad inventada, y la web lo dice. Nada real de este edificio sale, y se borra lo que hubiera guardado.',
      ],
      calm: [
        'En calma',
        'Sin actividad. Tampoco sale nada real, y se borra lo que hubiera guardado.',
      ],
    },
  },
  people: {
    hint: 'Pon las salas que quieras y elige de qué tipo es cada una. Quien no tiene trabajo se mueve por donde quiere; en el comedor y la recepción no trabaja nadie.',
    add: 'Añadir personaje',
    fresh: 'Nuevo',
    name: 'Nombre',
    look: 'Personaje',
    looks: {
      'woman-1': 'Con muletas',
      'woman-2': 'Ejecutiva',
      'woman-3': 'Pelirroja con coleta',
      'woman-4': 'Con collar',
      'woman-5': 'Científica',
      'woman-6': 'Con coletas',
      'man-1': 'Con gafas',
      'man-2': 'Policía',
      'man-3': 'Barbudo',
      'man-4': 'Con traje',
      'man-5': 'Científico',
      'man-6': 'Con tirantes',
      'man-7': 'Pirata',
      worker: 'Con casco',
      robot: 'Robot',
      alien: 'Alienígena',
      knight: 'Caballero',
      zombie: 'Zombi',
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
    rooms: (now, most) => `Salas: ${now} de ${most}`,
    crew: (n) => (n === 1 ? '1 personaje' : `${n} personajes`),
    dropRoom: 'Quitar sala',
    furnish: 'Colocar los muebles',
    addRoom: 'Añadir sala',
    ai: 'Que la monte mi IA',
    roomKind: 'Tipo',
    kinds: {
      frontend: 'Interfaz',
      backend: 'Servidor',
      database: 'Datos',
      auth: 'Acceso y secretos',
      cicd: 'CI/CD',
      security: 'Seguridad',
      testing: 'Pruebas',
      infra: 'Infraestructura',
      mobile: 'Móvil',
      design: 'Diseño',
      docs: 'Documentación',
      ai: 'IA',
      kitchen: 'Comedor',
      reception: 'Recepción',
    },
    lastRoom: 'Tiene que quedar al menos una sala de trabajo.',
    noOffice: 'Este tipo de oficina todavía no está construido.',
  },
  crew: {
    title: 'Agentes de IA en directo',
    hint: 'Si trabajas con Claude Code, cada agente puede ser un personaje: se le ve en su mesa y qué está haciendo. Solo lo ve quien tenga un código tuyo con detalle. Nunca salen lo que le pides, el código ni los archivos.',
    hire: 'Poner a mi equipo en la oficina',
    hired: (names) => `En esta oficina: ${names.join(', ')}.`,
    hiredNow: 'Tu equipo ya tiene mesa. Guarda para que cuente.',
    names: {
      jefe: 'Jefe',
      desarrollador: 'Desarrollador',
      qa: 'QA',
      'revisor-seguridad': 'Revisor',
    },
    saveFirst: 'Guarda tu ciudad y podrás conectar tu equipo.',
    order:
      'En el ordenador donde usas Claude Code, en una terminal dentro de la carpeta del proyecto, ejecuta esto y pega abajo la huella que te da:',
    print: 'Huella de tu equipo',
    printHint:
      'Son 64 letras y números. Te la da la orden «conectar» en el ordenador donde trabaja Claude Code. La llave no sale de allí.',
    connect: 'Conectar',
    wrong: 'Eso no es una huella: son 64 letras y números.',
    connected: 'Conectado. En cuanto un agente trabaje, se le verá en la oficina.',
    refused:
      'No se ha podido. Si esa huella ya estaba puesta, ejecuta la orden otra vez para tener una nueva.',
    failed: 'No se han podido cargar tus equipos. Recarga la página.',
    key: 'Equipo conectado',
    drop: 'Anular',
    sure: 'Pulsa otra vez',
    dropped: 'Anulado. Ese equipo ya no puede contar nada.',
    post: 'Agente de IA al que representa',
    postHint:
      'El nombre de su puesto en Claude Code, como «qa». La sesión principal es «jefe». Vacío, ninguno.',
  },
  furnish: {
    back: 'Volver a la oficina',
    title: (room) => `Muebles de ${room}`,
    floor: 'Plano de la sala',
    cellAt: (x, z) => `Columna ${x}, fila ${z}`,
    doorAt: (x, z) => `Columna ${x}, fila ${z}, junto a una puerta`,
    pieceAt: (name, x, z) => `${name}, en la columna ${x}, fila ${z}`,
    hint: 'Elige un mueble de abajo, o pulsa uno del plano para moverlo, girarlo o quitarlo. En amarillo, las puertas.',
    place: (name) => `${name}: pulsa en el plano dónde lo quieres.`,
    pickFirst: 'Primero elige un mueble.',
    full: 'Esta sala ya no admite más muebles.',
    refused: {
      outside: 'Ahí se sale de la sala.',
      taken: 'Ahí ya hay algo.',
      blocks: 'Ahí cerraría el paso.',
    },
    turn: 'Girar',
    drop: 'Quitar',
    reset: 'Volver a los muebles de serie',
    copy: 'Poner otro igual',
    shelves: 'Catálogo de muebles',
    search: 'Buscar un mueble',
    found: (n) =>
      n === 0 ? 'No hay ninguno con ese nombre.' : `${n} ${n === 1 ? 'mueble' : 'muebles'}`,
    loading: 'Preparando el catálogo…',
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
      sim: ['Animada', 'Con actividad inventada, y la web lo dice.'],
      safe: ['En calma', 'Sin actividad.'],
    },
    real: 'Lo que pasa de verdad solo lo ve quien tenga un código tuyo. Se crean en Invitados.',
    listed: 'Salir en Explorar',
    listedHint: 'Cualquiera podrá encontrar tu ciudad sin tener su dirección.',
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
    ready: (pages) =>
      `${pages === 1 ? 'Listo, 1 página' : `Listo, ${pages} páginas`}. Se publicará cuando guardes tu ciudad.`,
    use: 'Usar este CV',
    pick: 'Subir PDF',
    change: 'Cambiar PDF',
    drop: 'Quitar PDF',
    has: (pages) => (pages === 1 ? 'Subido, 1 página.' : `Subido, ${pages} páginas.`),
    contacts:
      'Tu CV lleva un correo o un teléfono, y lo verá cualquiera. Una vez descargado no se puede retirar.',
    refused: 'No se ha podido subir',
    problem: {
      big: 'pesa más de 3 MB.',
      locked: 'está protegido con contraseña.',
      long: 'tiene más de 4 páginas.',
      unreadable: 'no se puede leer. Prueba a guardarlo otra vez como PDF.',
    },
    check: '¿Publicar este CV?',
    checkHint:
      'Esto es lo que verá y podrá descargar cualquiera. Se publica una copia: el archivo original no sale de tu equipo.',
    copyable: 'Texto que se podrá copiar, incluido lo que esté tapado',
    noText:
      'No lleva texto que se pueda leer: los programas que filtran candidaturas no verán nada, y aquí no se puede avisar si enseña un correo o un teléfono.',
    accept: 'Publicar CV',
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
    platform: 'Myzum para más gente',
    platformHint:
      'Tu propia plataforma: eventos reales de GitHub, códigos de invitado y ciudades para otras personas.',
    platformGo: 'Ponerla en marcha o cambiar quién entra',
    account: 'Borrar tu cuenta',
    accountHint: (login) =>
      `Se borran tu ciudad y tu cuenta, y no se puede deshacer. Escribe ${login} para confirmarlo.`,
    accountDrop: 'Borrar todo',
    accountFailed: 'No se ha podido borrar. Prueba otra vez.',
  },
};

const en: EditStrings = {
  title: 'Edit my city',
  tabs: { buildings: 'Buildings', city: 'City', cv: 'CV', guests: 'Guests', more: 'Backup' },
  projectTabs: { look: 'Building', people: 'Office', facts: 'Details', github: 'GitHub' },
  guests: {
    hint: 'Anyone can see your city with its address. What is really going on in your repositories is only for people who have a code from you.',
    saveFirst: 'Save your city and you will be able to invite people.',
    watch: 'Watch my city live',
    ready: 'Code created',
    once: (name) =>
      `Send this link to ${name}. Copy it now: for security, it will not be shown again.`,
    copyLink: 'Copy link',
    copyCode: 'Copy just the code',
    copied: 'Copied.',
    copyFailed: 'Could not copy it. Select it and copy it by hand.',
    create: 'Invite someone',
    who: 'Who is it for',
    whoHint: 'Only you see this, to know which one to cancel.',
    sees: 'What they will see',
    modes: {
      full: ['In detail', 'Whatever you turned on in each building, right away.'],
      safe: [
        'In brief',
        'Whether things go well or badly, without details and a few minutes late.',
      ],
    },
    lasts: 'How long it lasts',
    days: (n) => (n === 1 ? '1 day' : `${n} days`),
    go: 'Create code',
    needsName: 'Write who it is for.',
    failed: 'That did not work. Try again.',
    tooMany: 'You have 20 active codes, which is the maximum. Cancel one.',
    active: 'Active codes',
    none: 'None.',
    loadFailed: 'They could not be loaded. Reload the page.',
    until: (day) => `until ${day}`,
    drop: 'Cancel',
    sure: 'Press again to cancel it',
    dropped: 'Cancelled. Whoever was using it no longer sees anything.',
    me: 'Me',
  },
  pick: {
    title: 'What do you want to build?',
    hint: 'Your public GitHub repositories. Tick the ones you want in your city: each one becomes a building.',
    loading: 'Looking for your projects on GitHub…',
    failed:
      'GitHub is not giving us your list right now. Sign in again and we ask for it on your behalf: you will not lose anything.',
    signAgain: 'Sign in with GitHub again',
    again: 'Try again',
    none: 'We found no public repositories in your GitHub account.',
    all: 'All your public repositories already have a building.',
    go: (n) => (n ? `Build ${n === 1 ? 'one building' : `${n} buildings`}` : 'Tick at least one'),
    tooMany: (room) => `At most ${room} at a time`,
    others: 'Private and other connected ones',
    othersHint:
      'Only you see this list. The building does not carry the repository name, nor show in your city until you want it to.',
    add: 'Add',
    addThis: (name) => `Add ${name}`,
    added:
      'Added. Give it the name you want to show and check the rest. To make it visible, tick below that you want to show it.',
    missing:
      'Is the one you want missing? Tick it on GitHub, private ones too, and it will show up here.',
    missingGo: 'Choose repositories on GitHub',
    blank: 'Start an empty one',
    blankHint: 'Is your project not on GitHub?',
    empty: 'Add at least one project before saving.',
    wait: 'Hold on: some buildings are still being read.',
    reading: 'Reading the project on GitHub…',
    rising: 'Raising the building…',
    label: (name) => `Building ${name}…`,
    working: (n) => (n === 1 ? 'One building under way…' : `${n} buildings under way…`),
    gone: (name) => `${name} is no longer public on GitHub.`,
    done: 'Your city is ready. Press Save to publish it.',
    connect: 'Connect them live',
    connectHint: (n) =>
      n === 1
        ? 'We need your permission to know what happens in one project. It will already be ticked on GitHub.'
        : `We need your permission to know what happens in ${n} projects. They will already be ticked on GitHub.`,
    connectGo: 'Give permission on GitHub',
    connected: 'Connected. Save, and whatever happens in your projects will move their offices.',
  },
  github: {
    hint: 'Builds and alerts from that repository will move the office in this building, from the moment you save.',
    none: 'You have not connected any repository yet.',
    noApp: 'GitHub cannot be connected on this instance.',
    privacy: 'Myzum cannot read your code: it only learns whether something went well or badly.',
    loadFailed: 'Your repositories could not be loaded. Reload the page.',
    repo: 'Repository',
    fill: 'Fill in with its GitHub details',
    fetch: 'Get its details from GitHub',
    read: 'Done. You can now bring its real departments.',
    nothingNew: 'Done. Its folders do not say which parts it has.',
    unread:
      'GitHub did not answer in full. Press again: you will sign in and it will be read with your account.',
    filled: 'Filled in with what GitHub says. Change anything you like.',
    filledPrivate:
      'Filled in. This repository is private: check the description and technologies, because anyone will see them.',
    hidden:
      'The building is now hidden, in case it still says something about that private repository. Check it in Details.',
    nothing: 'None',
    lost: 'One that is no longer connected',
    isPrivate: 'private',
    more: 'Add or remove repositories on GitHub',
    optIn: 'Show this building even though its repository is private',
    optInHint:
      'Unless you tick this, the building is not shown in your city. The repository name is never shown.',
    shows: 'What people with a detailed code see',
    showsHint: 'If you tick nothing, they only see whether things go well or badly.',
    route: 'Show the route of each change',
    routeHint:
      'It shows branches, workflows, messages and who made each change, the latest past ones included. Security scans and the jobs of each workflow are decided separately, below.',
    routeDone:
      'People will see which change it is, its steps and which room each one is in. Save to make it count.',
    parts: 'Bring its real departments',
    partsHint: (names) =>
      `From its folders and automations: ${names.join(', ')}. It replaces the rooms you have now; Undo brings them back.`,
    partsDone: 'The office now has the departments of this repository.',
    display: {
      branches: ['Branches and workflows', 'For example, “main” and “CI”.'],
      commitMessages: ['Commit messages', 'Only the first line.'],
      authors: ['Who did it', 'Their GitHub user name.'],
      securityDetails: [
        'Security alerts',
        'That there is an alert and how serious it is, and how scans such as CodeQL are going. With workflows, the jobs of each one too. Never what they found.',
      ],
    },
    release: 'Workflow that publishes versions',
    releaseHint:
      'Its name as shown on GitHub. When it ends well, the office will celebrate it as a release.',
  },
  save: 'Save',
  saving: 'Saving…',
  saved: 'All saved',
  unsaved: 'You have unsaved changes',
  recovered: 'Here is what you left unsaved.',
  undo: 'Undo',
  see: 'See my city',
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
  loadFailed: 'Your city could not be opened.',
  signIn: 'Sign in to edit your city.',
  no3d: 'This browser cannot show the 3D city, but you can still edit it.',
  issue: { missing: 'This is required.', long: 'This is too long.', wrong: 'This is not valid.' },
  english: 'in English',
  automatic: 'Automatic',
  own: 'Another colour',
  up: 'Move up',
  down: 'Move down',
  remove: 'Remove',
  add: 'Add',
  back: 'All buildings',
  buildings: {
    hint: 'Pick a building, here or in the city, to change it.',
    add: 'Add project',
    empty: 'Your city is waiting for its first building.',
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
      twist: 'Twist',
      drum: 'Drum',
      steps: 'Steps',
      clock: 'Clock',
      helipad: 'Helipad',
      crystal: 'Crystal',
      greenhouse: 'Greenhouse',
      stack: 'Blocks',
    },
    height: 'Height',
    heights: { low: 'Low', usual: 'Its own', tall: 'Tall' },
    facade: 'Windows',
    facades: { usual: 'Its own', grid: 'Grid', bands: 'Bands', fins: 'Fins' },
    extras: 'Extras',
    extrasHint: (most) => `Mix up to ${most}. They suit any shape.`,
    extraNames: {
      garden: 'Garden',
      fountain: 'Fountain',
      flags: 'Flags',
      cafe: 'Street café',
      sign: 'Neon sign',
      screen: 'Giant screen',
      vines: 'Climbing plants',
      lights: 'Lit edges',
      rings: 'Rings of light',
      solar: 'Solar panels',
      balloon: 'Balloon',
      beams: 'Searchlights',
    },
    color: 'Facade',
    trim: 'Trim',
    reset: 'Back to the default look',
  },
  shows: {
    title: 'What people see inside',
    city: [
      'Same as the city',
      'Real activity with a code from you; without it, what you choose in City.',
    ],
    options: {
      real: [
        'Real',
        'What really happens, for people with a code from you. Quiet for everyone else.',
      ],
      sim: [
        'Simulated',
        'Made-up activity, and the site says so. Nothing real from this building leaves, and what was kept is erased.',
      ],
      calm: ['Quiet', 'No activity. Nothing real leaves either, and what was kept is erased.'],
    },
  },
  people: {
    hint: 'Have the rooms you want and choose what each one is. Anyone without work goes wherever they like; nobody works in the canteen or the reception.',
    add: 'Add character',
    fresh: 'New',
    name: 'Name',
    look: 'Character',
    looks: {
      'woman-1': 'With crutches',
      'woman-2': 'Executive',
      'woman-3': 'Redhead with ponytail',
      'woman-4': 'With necklace',
      'woman-5': 'Scientist in white',
      'woman-6': 'With pigtails',
      'man-1': 'With glasses',
      'man-2': 'Police officer',
      'man-3': 'Bearded',
      'man-4': 'In a suit',
      'man-5': 'Scientist',
      'man-6': 'With braces',
      'man-7': 'Pirate',
      worker: 'With hard hat',
      robot: 'Robot',
      alien: 'Alien',
      knight: 'Knight',
      zombie: 'Zombie',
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
    rooms: (now, most) => `Rooms: ${now} of ${most}`,
    crew: (n) => (n === 1 ? '1 character' : `${n} characters`),
    dropRoom: 'Remove room',
    furnish: 'Arrange the furniture',
    addRoom: 'Add room',
    ai: 'Let my AI set it up',
    roomKind: 'Type',
    kinds: {
      frontend: 'Frontend',
      backend: 'Backend',
      database: 'Data',
      auth: 'Access and secrets',
      cicd: 'CI/CD',
      security: 'Security',
      testing: 'Testing',
      infra: 'Infrastructure',
      mobile: 'Mobile',
      design: 'Design',
      docs: 'Documentation',
      ai: 'AI',
      kitchen: 'Canteen',
      reception: 'Reception',
    },
    lastRoom: 'At least one room to work in has to stay.',
    noOffice: 'This kind of office has not been built yet.',
  },
  crew: {
    title: 'AI agents, live',
    hint: 'If you work with Claude Code, each agent can be a character: people see it at its desk and what it is doing. Only those with a detailed code from you can see it. What you ask, the code and the files never leave.',
    hire: 'Bring my team into the office',
    hired: (names) => `In this office: ${names.join(', ')}.`,
    hiredNow: 'Your team has a desk. Save to make it count.',
    names: {
      jefe: 'Lead',
      desarrollador: 'Developer',
      qa: 'QA',
      'revisor-seguridad': 'Reviewer',
    },
    saveFirst: 'Save your city and you will be able to connect your team.',
    order:
      'On the computer where you use Claude Code, in a terminal inside the project folder, run this and paste below the fingerprint it gives you:',
    print: 'Fingerprint of your team',
    printHint:
      '64 letters and numbers. The “conectar” command gives it to you on the computer where Claude Code works. The key never leaves it.',
    connect: 'Connect',
    wrong: 'That is not a fingerprint: it has 64 letters and numbers.',
    connected: 'Connected. As soon as an agent works, it will show in the office.',
    refused:
      'It did not work. If that fingerprint was already in use, run the command again to get a new one.',
    failed: 'Your teams could not be loaded. Reload the page.',
    key: 'Team connected',
    drop: 'Revoke',
    sure: 'Press again',
    dropped: 'Revoked. That team can no longer say anything.',
    post: 'AI agent it stands for',
    postHint:
      'The name of its job in Claude Code, such as “qa”. The main session is “jefe”. Empty for none.',
  },
  furnish: {
    back: 'Back to the office',
    title: (room) => `Furniture in ${room}`,
    floor: 'Floor plan',
    cellAt: (x, z) => `Column ${x}, row ${z}`,
    doorAt: (x, z) => `Column ${x}, row ${z}, next to a door`,
    pieceAt: (name, x, z) => `${name}, at column ${x}, row ${z}`,
    hint: 'Choose something below, or press one on the plan to move, turn or remove it. Doors are in yellow.',
    place: (name) => `${name}: press the plan where you want it.`,
    pickFirst: 'Choose some furniture first.',
    full: 'This room cannot take any more furniture.',
    refused: {
      outside: 'It does not fit there.',
      taken: 'There is something there already.',
      blocks: 'It would block the way.',
    },
    turn: 'Turn',
    drop: 'Remove',
    reset: 'Back to the default furniture',
    copy: 'Place another one',
    shelves: 'Furniture catalogue',
    search: 'Find a piece',
    found: (n) => (n === 0 ? 'Nothing with that name.' : `${n} ${n === 1 ? 'piece' : 'pieces'}`),
    loading: 'Getting the catalogue ready…',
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
      sim: ['Lively', 'With made-up activity, and the page says so.'],
      safe: ['Quiet', 'No activity.'],
    },
    real: 'What is really going on is only for people who have a code from you. Create them in Guests.',
    listed: 'Show it in Explore',
    listedHint: 'Anyone will be able to find your city without having its address.',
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
    ready: (pages) =>
      `${pages === 1 ? 'Ready, 1 page' : `Ready, ${pages} pages`}. It will be published when you save your city.`,
    use: 'Use this CV',
    pick: 'Upload PDF',
    change: 'Replace PDF',
    drop: 'Remove PDF',
    has: (pages) => (pages === 1 ? 'Uploaded, 1 page.' : `Uploaded, ${pages} pages.`),
    contacts:
      'Your CV has an email or a phone number, and anyone will see it. Once downloaded, it cannot be taken back.',
    refused: 'Could not upload it',
    problem: {
      big: 'it is larger than 3 MB.',
      locked: 'it is protected with a password.',
      long: 'it has more than 4 pages.',
      unreadable: 'it cannot be read. Try saving it again as a PDF.',
    },
    check: 'Publish this CV?',
    checkHint:
      'This is what anyone will see and be able to download. A copy is published: the original file never leaves your computer.',
    copyable: 'Text people will be able to copy, including anything covered up',
    noText:
      'It has no readable text: the programs that screen applications will see nothing, and we cannot warn you if it shows an email or a phone number.',
    accept: 'Publish CV',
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
    platform: 'Myzum for more people',
    platformHint: 'Your own platform: real GitHub events, guest codes and cities for other people.',
    platformGo: 'Set it up or change who can join',
    account: 'Delete your account',
    accountHint: (login) =>
      `This deletes your city and your account, and cannot be undone. Type ${login} to confirm.`,
    accountDrop: 'Delete everything',
    accountFailed: 'Could not delete it. Try again.',
  },
};

export const EDIT: Record<Locale, EditStrings> = { es, en };
