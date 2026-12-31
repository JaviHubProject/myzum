import type { CrewAi, Project } from '@myzum/shared';
import { h } from '../dom.ts';
import { AI } from './ai-strings.ts';
import type { Crew } from './api.ts';
import { heldBack } from './draft.ts';
import { button, selectField, textField, twice } from './fields.ts';
import type { Desk } from './panels.ts';
import { applyPlan, linkPrompt, planPrompt, readPlan } from './plan.ts';

/** Las IA conectadas y lo que proponen. */
export interface CrewDesk extends Crew {
  /** No se ha podido cargar. */
  readonly failed: boolean;
  /** Un código para conectar un edificio, o `null`. */
  code: (projectId: string, ai: CrewAi) => Promise<string | null>;
  /** Vuelve a mirar qué hay, y repinta si ha cambiado. */
  look: () => Promise<void>;
  /** Su propuesta ya está colocada. */
  took: (projectId: string) => void;
  drop: (id: string) => void;
  /** Abre su ciudad con lo que pasa de verdad: aquí no se ve. */
  live: () => void;
}

/** El mismo nombre en todos los idiomas. */
const NAMES: Record<CrewAi, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  cursor: 'Cursor',
  gemini: 'Gemini CLI',
  copilot: 'GitHub Copilot CLI',
};
const AIS = Object.keys(NAMES) as CrewAi[];
type Choice = CrewAi | 'other';
const LAST = 'myzum:ai';
const LOOK_MS = 4000;
const WAIT_MS = 15 * 60_000;

/** Lo elegido en cada edificio mientras se edita. */
const chosen = new Map<string, Choice>();
/** El mensaje que se ha copiado y aún no se ha contestado. */
interface Waiting {
  projectId: string;
  ai: CrewAi;
  message: string;
  since: number;
}
let waiting: Waiting | null = null;

const remembered = (): Choice | null => {
  try {
    const kept = localStorage.getItem(LAST);
    return AIS.find((a) => a === kept) ?? null;
  } catch {
    return null;
  }
};
const remember = (ai: Choice) => {
  try {
    localStorage.setItem(LAST, ai);
  } catch {
    // Sin permiso para guardar, la próxima vez se elige otra vez.
  }
};

/** Mira cada poco si ya ha contestado, mientras la pantalla siga abierta. */
async function watch(mine: Waiting, look: () => Promise<void>): Promise<void> {
  while (waiting === mine && Date.now() - mine.since < WAIT_MS) {
    await new Promise((next) => setTimeout(next, LOOK_MS));
    if (waiting === mine && document.querySelector('.ai-wait')) await look();
  }
}

/** La pantalla de la IA con la que se trabaja en un proyecto (ADR 0051, 0052). */
export function aiPanel(d: Desk, p: Project): HTMLElement[] {
  const t = AI[d.locale];
  const { crew } = d;
  const office = () => d.go({ at: 'project', id: p.id, tab: 'people' });
  const again = () => d.go({ at: 'project', id: p.id, tab: 'people', ai: true });
  const secret = p.sources.some((s) => s.connector === 'github' && s.repoVisibility === 'private');
  const hidden = secret || heldBack(p);
  const task = planPrompt(p.name, hidden);
  const mine = (crew?.keys ?? []).filter((k) => k.projectId === p.id);
  const choice = chosen.get(p.id) ?? mine[0]?.ai ?? remembered() ?? 'claude';

  const place = (text: string): boolean => {
    const plan = readPlan(text);
    if (!plan) return false;
    if (waiting?.projectId === p.id) waiting = null;
    d.rebuild(() => applyPlan(p, plan, d.s.buildings.fresh));
    office();
    d.say(t.done(plan.rooms.length, plan.team.length));
    return true;
  };
  const suggested = crew?.plans.find((x) => x.projectId === p.id);
  const take = () => {
    if (!suggested) return;
    if (place(JSON.stringify(suggested.plan))) crew?.took(p.id);
    else d.say(t.wrong);
  };
  const asked = waiting?.projectId === p.id ? waiting : null;
  const linked = asked && mine.some((k) => k.createdAt >= asked.since - 60_000);
  // Se estaba esperando: se coloca sola. Después de pintar, que esto se llama pintando.
  if (asked && suggested) setTimeout(take);

  const copy = (text: string, done: string) =>
    void navigator.clipboard.writeText(text).then(
      () => d.say(done),
      () => d.say(t.copyFailed),
    );
  const see = (text: string) =>
    h('details', { class: 'ask' }, h('summary', {}, t.see), h('pre', {}, text));
  const paste = (hint: string) =>
    textField(d.form, {
      label: t.answer,
      hint,
      max: 40_000,
      area: true,
      value: '',
      onInput: (text) => {
        // Aún puede estar escribiendo: solo se dice que no vale si ya parecía acabado.
        if (text.trim() && !place(text) && text.includes('}')) d.say(t.wrong);
      },
    });
  const link = async (ai: CrewAi) => {
    const since = Date.now();
    const code = await crew?.code(p.id, ai);
    if (!crew || !code) return d.say(t.refused);
    const mail: Waiting = {
      ...{ projectId: p.id, ai, since },
      message: linkPrompt(location.origin, code, planPrompt(p.name, hidden, true)),
    };
    waiting = mail;
    remember(ai);
    again();
    copy(mail.message, t.paste[ai]);
    void watch(mail, crew.look).then(() => {
      if (waiting !== mail) return;
      waiting = null;
      d.say(t.expired);
    });
  };

  const connecting = (ai: CrewAi): (HTMLElement | null)[] => {
    if (d.slug === null) return [h('p', { class: 'hint' }, t.saveFirst)];
    if (asked?.ai !== ai) return [button(t.copy(NAMES[ai]), () => void link(ai), 'main build')];
    return [
      h(
        'div',
        { class: 'made ai-wait' },
        h('p', { role: 'status' }, linked ? t.linked : t.waiting),
        linked ? null : h('p', { class: 'hint' }, `${t.paste[ai]} ${t.lasts}`),
        t.after[ai] ? h('p', { class: 'hint' }, t.after[ai]) : null,
        linked ? null : button(t.copyAgain, () => copy(asked.message, t.copied)),
        linked ? null : see(asked.message),
      ),
    ];
  };

  return [
    button(t.back, office, 'back'),
    h('h3', {}, t.title),
    h('p', { class: 'hint' }, t.hint),
    suggested && !asked
      ? h(
          'div',
          { class: 'made' },
          h('p', {}, t.ready),
          button(t.place, take, 'main'),
          button(t.discard, () => {
            crew?.took(p.id);
            again();
          }),
        )
      : null,
    crew
      ? selectField<Choice>(d.form, {
          label: t.which,
          value: choice,
          options: [
            ...AIS.map((value) => ({ value, text: NAMES[value] })),
            { value: 'other', text: t.other },
          ],
          onPick: (v) => {
            chosen.set(p.id, v);
            again();
          },
        })
      : null,
    ...(crew && choice !== 'other'
      ? [
          ...connecting(choice),
          h('details', { class: 'ask' }, h('summary', {}, t.byHand), paste(t.byHandHint)),
        ]
      : [
          h('p', { class: 'hint' }, t.otherHint),
          button(t.copyPlain, () => copy(task, t.copied), 'main build'),
          see(task),
          paste(t.answerHint),
        ]),
    crew?.failed ? h('p', {}, t.failed) : null,
    ...(crew && mine.length
      ? [
          h('h3', {}, t.teams),
          h(
            'ul',
            { class: 'guests', role: 'list' },
            ...mine.map((k) =>
              h(
                'li',
                {},
                h('span', {}, NAMES[k.ai]),
                h('small', {}, new Date(k.createdAt).toLocaleString(d.locale)),
                twice(t.drop, t.sure, () => crew.drop(k.id)),
              ),
            ),
          ),
        ]
      : []),
  ].filter((x) => x !== null);
}
