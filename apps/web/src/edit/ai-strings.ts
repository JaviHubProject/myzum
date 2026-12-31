import type { CrewAi, Locale } from '@myzum/shared';

/** Los textos de la pantalla de tu IA. Aparte de los demás: solo se descargan al abrirla. */
export interface AiStrings {
  title: string;
  hint: string;
  which: string;
  other: string;
  copy: (ai: string) => string;
  copyAgain: string;
  paste: Record<CrewAi, string>;
  after: Partial<Record<CrewAi, string>>;
  lasts: string;
  waiting: string;
  linked: string;
  expired: string;
  refused: string;
  saveFirst: string;
  copied: string;
  copyFailed: string;
  see: string;
  ready: string;
  place: string;
  discard: string;
  byHand: string;
  byHandHint: string;
  otherHint: string;
  copyPlain: string;
  answer: string;
  answerHint: string;
  done: (rooms: number, team: number) => string;
  wrong: string;
  back: string;
  teams: string;
  failed: string;
  drop: string;
  sure: string;
}

export const AI: Record<Locale, AiStrings> = {
  es: {
    title: 'La IA de este edificio',
    hint: 'Conéctala con un solo mensaje. Propondrá las salas, el equipo y la descripción según lo que hay de verdad en el proyecto, y desde entonces se verá en la oficina qué está haciendo cada agente. Tú lo cambias, lo guardas o lo deshaces.',
    which: '¿Con qué IA trabajas en este proyecto?',
    other: 'Otra, o un chat normal',
    copy: (ai) => `Copiar el mensaje para ${ai}`,
    copyAgain: 'Copiarlo otra vez',
    paste: {
      claude: 'Copiado. Pégalo en Claude Code, en una sesión abierta en la carpeta del proyecto.',
      codex: 'Copiado. Pégalo en Codex, abierto en la carpeta del proyecto.',
      cursor: 'Copiado. Pégalo en el chat del agente de Cursor, con el proyecto abierto.',
      gemini: 'Copiado. Pégalo en Gemini CLI, abierto en la carpeta del proyecto.',
      copilot: 'Copiado. Pégalo en GitHub Copilot CLI, abierto en la carpeta del proyecto.',
    },
    after: {
      codex: 'La primera vez, Codex te pedirá aprobar los avisos: escribe /hooks y acéptalos.',
    },
    lasts:
      'Tu IA te pedirá permiso para descargar y ejecutar un archivo pequeño. Es normal, y puedes leerlo antes. El mensaje vale una sola vez y caduca en 15 minutos.',
    waiting: 'Esperando a que se conecte. No cierres esta pantalla.',
    linked:
      'Conectada. Ahora está mirando el proyecto para proponer la oficina: puede tardar un par de minutos.',
    expired: 'El mensaje ha caducado. Copia otro.',
    refused: 'No se ha podido. Prueba otra vez en un momento.',
    saveFirst: 'Guarda tu ciudad primero y podrás conectar tu IA.',
    copied: 'Copiado.',
    copyFailed: 'No se ha podido copiar. Ábrelo aquí debajo y cópialo a mano.',
    see: 'Ver el mensaje',
    ready: 'Tu IA ha propuesto una oficina para este edificio.',
    place: 'Colocarla',
    discard: 'Descartarla',
    byHand: '¿No puede conectarse? Pega aquí su propuesta',
    byHandHint:
      'Si tu IA no tiene acceso a internet, pídele que te enseñe el JSON en el chat y pégalo.',
    otherHint:
      'Esta no puede contar lo que hace en directo, pero sí proponer la oficina. En un chat normal, súbele antes el proyecto o cuéntale qué hace.',
    copyPlain: 'Copiar el mensaje',
    answer: 'Pega aquí su respuesta',
    answerHint: 'Tal cual, aunque traiga explicaciones alrededor. Se coloca al momento.',
    done: (rooms, team) =>
      `Hecho: ${rooms === 1 ? 'una sala' : `${rooms} salas`}${team ? ` y ${team === 1 ? 'un agente' : `${team} agentes`}` : ''}. Revísalo y guarda, o pulsa Deshacer.`,
    wrong:
      'Ahí no hay ninguna sala que Myzum entienda. Pídele a tu IA que responda solo con el JSON.',
    back: 'Volver a la oficina',
    teams: 'Conectadas a este edificio',
    failed: 'No se han podido cargar. Recarga la página.',
    drop: 'Anular',
    sure: 'Pulsa otra vez',
  },
  en: {
    title: 'The AI of this building',
    hint: 'Connect it with a single message. It will suggest the rooms, the team and the description from what is really in the project, and from then on the office will show what each agent is doing. You change it, save it or undo it.',
    which: 'Which AI do you use for this project?',
    other: 'Another one, or a plain chat',
    copy: (ai) => `Copy the message for ${ai}`,
    copyAgain: 'Copy it again',
    paste: {
      claude: 'Copied. Paste it into Claude Code, in a session open in the project folder.',
      codex: 'Copied. Paste it into Codex, open in the project folder.',
      cursor: 'Copied. Paste it into the Cursor agent chat, with the project open.',
      gemini: 'Copied. Paste it into Gemini CLI, open in the project folder.',
      copilot: 'Copied. Paste it into GitHub Copilot CLI, open in the project folder.',
    },
    after: {
      codex:
        'The first time, Codex will ask you to approve the hooks: type /hooks and accept them.',
    },
    lasts:
      'Your AI will ask for permission to download and run a small file. That is expected, and you can read it first. The message works once and expires in 15 minutes.',
    waiting: 'Waiting for it to connect. Keep this screen open.',
    linked:
      'Connected. It is now looking at the project to suggest the office: it may take a couple of minutes.',
    expired: 'The message has expired. Copy a new one.',
    refused: 'It did not work. Try again in a moment.',
    saveFirst: 'Save your city first and you will be able to connect your AI.',
    copied: 'Copied.',
    copyFailed: 'It could not be copied. Open it below and copy it by hand.',
    see: 'See the message',
    ready: 'Your AI has suggested an office for this building.',
    place: 'Put it in place',
    discard: 'Discard it',
    byHand: 'It cannot connect? Paste its suggestion here',
    byHandHint:
      'If your AI has no internet access, ask it to show you the JSON in the chat and paste it.',
    otherHint:
      'This one cannot say what it is doing live, but it can suggest the office. In a plain chat, upload the project first or tell it what it does.',
    copyPlain: 'Copy the message',
    answer: 'Paste its answer here',
    answerHint: 'As it is, even with explanations around it. It is put in place straight away.',
    done: (rooms, team) =>
      `Done: ${rooms === 1 ? 'one room' : `${rooms} rooms`}${team ? ` and ${team === 1 ? 'one agent' : `${team} agents`}` : ''}. Check it and save, or press Undo.`,
    wrong:
      'There is no room in there that Myzum understands. Ask your AI to answer with the JSON only.',
    back: 'Back to the office',
    teams: 'Connected to this building',
    failed: 'They could not be loaded. Reload the page.',
    drop: 'Revoke',
    sure: 'Press again',
  },
};
