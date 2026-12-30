import type { Locale } from '@myzum/shared';

/** Los textos de la pantalla de tu IA. Aparte de los demás: solo se descargan al abrirla. */
export interface AiStrings {
  title: string;
  hint: string;
  ask: string;
  askHint: string;
  copy: string;
  copied: string;
  copyFailed: string;
  see: string;
  answer: string;
  answerHint: string;
  done: (rooms: number, team: number) => string;
  wrong: string;
  back: string;
}

export const AI: Record<Locale, AiStrings> = {
  es: {
    title: 'Que la monte tu IA',
    hint: 'Tu IA mira el proyecto y propone sus salas, su equipo, una descripción y sus tecnologías. Myzum lo coloca todo y tú cambias lo que quieras. No se publica nada hasta que guardes.',
    ask: '1. Pásale este mensaje',
    askHint:
      'Pégalo en la IA con la que trabajas en este proyecto: Claude Code, Codex, Cursor, Gemini, Copilot… Si usas un chat normal, súbele antes el proyecto o cuéntale qué hace.',
    copy: 'Copiar el mensaje',
    copied: 'Copiado. Pégalo en tu IA y vuelve con lo que te responda.',
    copyFailed: 'No se ha podido copiar. Ábrelo aquí debajo y cópialo a mano.',
    see: 'Ver el mensaje',
    answer: '2. Pega aquí su respuesta',
    answerHint: 'Tal cual, aunque traiga explicaciones alrededor. Se coloca al momento.',
    done: (rooms, team) =>
      `Hecho: ${rooms === 1 ? 'una sala' : `${rooms} salas`}${team ? ` y ${team === 1 ? 'un agente' : `${team} agentes`}` : ''}. Revísalo y guarda, o pulsa Deshacer.`,
    wrong:
      'Ahí no hay ninguna sala que Myzum entienda. Pídele a tu IA que responda solo con el JSON.',
    back: 'Volver a la oficina',
  },
  en: {
    title: 'Let your AI set it up',
    hint: 'Your AI looks at the project and suggests its rooms, its team, a description and its technologies. Myzum puts it all in place and you change whatever you want. Nothing is published until you save.',
    ask: '1. Give it this message',
    askHint:
      'Paste it into the AI you use for this project: Claude Code, Codex, Cursor, Gemini, Copilot… If you use a plain chat, upload the project first or tell it what it does.',
    copy: 'Copy the message',
    copied: 'Copied. Paste it into your AI and come back with its answer.',
    copyFailed: 'It could not be copied. Open it below and copy it by hand.',
    see: 'See the message',
    answer: '2. Paste its answer here',
    answerHint: 'As it is, even with explanations around it. It is put in place straight away.',
    done: (rooms, team) =>
      `Done: ${rooms === 1 ? 'one room' : `${rooms} rooms`}${team ? ` and ${team === 1 ? 'one agent' : `${team} agents`}` : ''}. Check it and save, or press Undo.`,
    wrong:
      'There is no room in there that Myzum understands. Ask your AI to answer with the JSON only.',
    back: 'Back to the office',
  },
};
