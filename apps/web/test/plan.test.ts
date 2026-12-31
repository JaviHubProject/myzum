import { MAX_OFFICE_ROOMS, parsePageConfig } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { newProject, own, starter } from '../src/edit/draft.ts';
import { applyPlan, planPrompt, readPlan } from '../src/edit/plan.ts';

const FRESH = 'Proyecto nuevo';
const base = () => {
  const draft = starter('ada-demo', 'Ada');
  return { draft, project: newProject(draft, FRESH) };
};
const problems = (draft: unknown) => {
  const result = parsePageConfig(draft);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
};
const ANSWER = {
  myzum: 1,
  about: { es: 'Avisa de la marea.', en: 'Tells you the tide.' },
  stack: ['Rust', 'SQLite'],
  rooms: [
    { kind: 'backend', es: 'Motor', en: 'Engine' },
    { kind: 'testing', es: 'Pruebas' },
    { kind: 'docs', es: 'Guías' },
  ],
  team: [
    { id: 'jefe', name: 'Jefa', room: 'Motor' },
    { id: 'QA Rápido', name: 'Quique', room: 'Pruebas' },
  ],
};

describe('la oficina que propone una IA (ADR 0051)', () => {
  it('entiende la respuesta aunque venga con explicaciones, y monta la oficina', () => {
    const chatty = `¡Claro! Uso {llaves} así:\n\`\`\`json\n${JSON.stringify(ANSWER, null, 2)}\n\`\`\`\nDime si cambio algo.`;
    const plan = readPlan(chatty);
    expect(plan?.rooms).toHaveLength(3);
    const { draft, project } = base();
    applyPlan(project, plan!, FRESH);
    expect(problems(draft)).toEqual([]);
    const { rooms, agents } = own(project);
    expect(rooms.map((r) => r.name.es).slice(0, 3)).toEqual(['Motor', 'Pruebas', 'Guías']);
    expect(rooms[0]?.name.en).toBe('Engine');
    // El comedor y la recepción se quedan.
    expect(rooms.map((r) => r.kind)).toEqual(expect.arrayContaining(['kitchen', 'reception']));
    // Cada agente, en su sala y con el puesto con el que avisará: el mismo que saca equipo.ts.
    const at = (crew: string) => {
      const a = agents.find((x) => x.crew === crew);
      return [a?.name, rooms.find((r) => r.id === a?.room)?.name.es];
    };
    expect(at('jefe')).toEqual(['Jefa', 'Motor']);
    expect(at('qa-ra-pido')).toEqual(['Quique', 'Pruebas']);
    expect(project.summary).toEqual(ANSWER.about);
    expect(project.stack).toEqual(ANSWER.stack);
  });

  it('no pisa lo que su dueño ha escrito, y repetirlo no duplica a nadie', () => {
    const { project } = base();
    project.summary = { es: 'Lo mío.' };
    project.stack = ['COBOL'];
    const plan = readPlan(JSON.stringify(ANSWER))!;
    applyPlan(project, plan, FRESH);
    const once = structuredClone(project);
    applyPlan(project, plan, FRESH);
    expect(project).toEqual(once);
    expect(project.summary.es).toBe('Lo mío.');
    expect(project.stack).toEqual(['COBOL']);
  });

  it('de lo que contesta solo se copia lo conocido, limpio y recortado', () => {
    const plan = readPlan(
      JSON.stringify({
        rooms: [
          {
            kind: 'backend',
            es: `A\u202Eb\u0000\u200B  c${'x'.repeat(99)}`,
            url: 'https://CANARY',
          },
          { kind: 'constructor', es: 'CANARY' },
          { kind: 'kitchen', es: 'CANARY' },
          { kind: 'docs', es: 7 },
        ],
        team: [{ id: '../../jefe', name: 'Jefe', look: 'CANARY', room: 'no existe' }],
        page: 'CANARY',
      }),
    );
    expect(JSON.stringify(plan)).not.toContain('CANARY');
    expect(plan?.rooms).toHaveLength(1);
    expect(plan?.rooms[0]?.name.es).toMatch(/^A b cx+$/);
    expect(plan?.rooms[0]?.name.es).toHaveLength(40);
    expect(plan?.team).toEqual([{ id: 'jefe', name: 'Jefe', room: -1 }]);
    const crowd = Array.from({ length: 30 }, (_, i) => ({ id: `a${i}`, name: 'A' }));
    expect(readPlan(JSON.stringify({ rooms: ANSWER.rooms, team: crowd }))?.team).toHaveLength(12);
    const pieces = Array.from({ length: 10 }, (_, i) => ({ kind: 'docs', es: `Pieza ${i}` }));
    expect(readPlan(JSON.stringify({ rooms: pieces }))?.rooms).toHaveLength(MAX_OFFICE_ROOMS);
    const half = readPlan(JSON.stringify({ rooms: [{ kind: 'docs', es: `${'x'.repeat(39)}🐻` }] }));
    expect(half?.rooms[0]?.name.es).toBe('x'.repeat(39));
    for (const junk of [
      '',
      'hola',
      '{}',
      '{"rooms":[]}',
      '[1]',
      '{"rooms":{}}',
      '{'.repeat(30_000),
    ])
      expect(readPlan(junk), junk.slice(0, 20)).toBeNull();
    expect(readPlan(' '.repeat(50_000) + JSON.stringify(ANSWER))).toBeNull();
  });

  it('conteste lo que conteste, la ciudad se puede guardar', () => {
    let seed = 20261231;
    const dice = (n: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      return (seed >> 8) % n;
    };
    const many = <T>(most: number, make: () => T) => Array.from({ length: dice(most + 1) }, make);
    const odd = [
      'a',
      'API',
      '\u202E',
      '\uD800',
      '\u0000',
      ' ',
      'ñ',
      'ﬁ',
      '🐻',
      '-',
      '"',
      '<b>',
      '\u00AD',
      '9',
    ];
    const name = () => many(50, () => odd[dice(odd.length)]).join('');
    const kinds = ['backend', 'docs', 'ai', 'auth', 'mobile', 'reception', 'nada'];
    const answer = () => ({
      about: { es: name().repeat(dice(12)), en: name() },
      stack: many(12, name),
      rooms: many(16, () => ({ kind: kinds[dice(kinds.length)], es: name(), en: name() })),
      team: many(16, () => ({ id: name(), name: name(), room: name() })),
    });
    let used = 0;
    for (let n = 0; n < 400; n++) {
      const { draft, project } = base();
      const said = [answer(), answer()];
      for (const x of said) {
        const plan = readPlan(JSON.stringify(x));
        if (plan) applyPlan(project, plan, FRESH);
        if (plan) used++;
      }
      expect(problems(draft), JSON.stringify(said)).toEqual([]);
    }
    expect(used).toBeGreaterThan(300);
  });

  it('el mensaje avisa de que se va a ver, y del nombre si el repo es privado', () => {
    expect(planPrompt('Marea', false)).toContain('Lo va a ver cualquiera');
    expect(planPrompt('Marea', false)).not.toContain('es privado');
    expect(planPrompt('Marea', true)).toContain('tampoco pongas su nombre');
    // Pegar el mensaje en vez de la respuesta no monta nada.
    expect(readPlan(planPrompt('Marea', false))).toBeNull();
    expect(readPlan(planPrompt('Marea', false).replaceAll('…', 'Motor'))?.rooms).toHaveLength(1);
  });
});
