import { isCommon } from '@myzum/engine';
import type { LocalizedText, Project, RoomKind } from '@myzum/shared';
import { newAgent, own, put, ROLE_OF, settle } from './draft.ts';
import type { Agent } from './draft.ts';

/** Lo que propone la IA de alguien para la oficina de su proyecto (ADR 0051). Es texto de fuera. */
export interface Plan {
  rooms: { kind: RoomKind; name: LocalizedText }[];
  team: { id: string; name: string; room: number }[];
  about?: LocalizedText;
  stack: string[];
}

/** Las salas en las que se trabaja; el comedor y la recepción ya están. */
const KINDS = (Object.keys(ROLE_OF) as RoomKind[]).filter((k) => !isCommon(k));
/** Con el comedor y la recepción, el tope de una oficina. */
const MOST_ROOMS = 10;
const MOST_TEAM = 12;
const MOST_TEXT = 40_000;

/**
 * El mensaje que se le pega a la IA. No lleva nada del proyecto salvo el nombre de su edificio, que ya es
 * público: lo demás lo mira ella.
 */
export function planPrompt(building: string, hidden: boolean): string {
  return `Mira este proyecto y propón cómo sería su oficina en Myzum, un portfolio en el que cada proyecto es un edificio, cada parte del proyecto una sala y cada agente de IA un personaje. En Myzum se llama «${building}».

Qué tienes que decidir:
1. Las salas: de 3 a ${MOST_ROOMS}, una por cada parte que exista de verdad en el proyecto (carpetas, servicios, automatismos). No inventes partes. De cada una, su tipo y un nombre corto, de 40 letras como mucho, en español y en inglés.
   Tipos: ${KINDS.join(', ')}.
2. El equipo: los agentes de IA que trabajan en este proyecto. Tú eres "jefe". Si hay subagentes definidos, uno por cada uno, con su nombre exacto en "id". Si no hay, solo "jefe". En "room", el nombre en español de su sala.
3. Una descripción de una o dos frases, para alguien que no lo conoce, y hasta 8 tecnologías.

Lo va a ver cualquiera. No pongas claves, direcciones internas, nombres de clientes o personas, fallos de seguridad ni rutas de archivos.${hidden ? ' El repositorio es privado: tampoco pongas su nombre.' : ''}

No cambies nada del proyecto. Responde solo con este JSON, relleno:

{
  "myzum": 1,
  "about": { "es": "…", "en": "…" },
  "stack": ["…"],
  "rooms": [{ "kind": "backend", "es": "…", "en": "…" }],
  "team": [{ "id": "jefe", "name": "Jefe", "room": "…" }]
}
`;
}

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const listOf = (v: unknown): Loose[] => (Array.isArray(v) ? v.filter(isObject) : []);
/** Lo mismo que se admite al guardar: sin caracteres invisibles ni de dirección. */
const line = (v: unknown, max: number): string =>
  (typeof v === 'string' ? v : '')
    .slice(0, max * 4)
    .normalize('NFKC')
    .replace(/[\p{C}\u2028\u2029]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    // El corte puede partir un emoji por la mitad.
    .replace(/\p{Cs}$/u, '')
    .trim();
const both = (v: Loose, max: number): LocalizedText | null => {
  // Sin una letra ni una cifra no es un nombre: es el hueco del ejemplo sin rellenar.
  const [es, en] = ['es', 'en']
    .map((k) => line(v[k], max))
    .map((x) => (/[\p{L}\p{N}]/u.test(x) ? x : ''));
  return es || en ? { es: es || en || '', ...(en && { en }) } : null;
};
/** Igual que saca el puesto `equipo.ts`: si no, sus avisos no encontrarían a su personaje. */
const slug = (v: unknown): string =>
  line(v, 80)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

/** El JSON que haya en lo que ha contestado, aunque venga con explicaciones alrededor. */
function dig(text: string): Loose | null {
  const end = text.lastIndexOf('}');
  // Con el primer `{` suele bastar; si antes había otra llave suelta, con alguno de los siguientes.
  for (let at = text.indexOf('{'), n = 0; at >= 0 && at < end && n < 20; n++) {
    try {
      const found: unknown = JSON.parse(text.slice(at, end + 1));
      if (isObject(found) && 'rooms' in found) return found;
    } catch {
      // No empezaba aquí.
    }
    at = text.indexOf('{', at + 1);
  }
  return null;
}

/** Copia solo lo que se conoce, recortado. `null` si no hay ninguna sala que poner. */
export function readPlan(text: string): Plan | null {
  const found = text.length <= MOST_TEXT ? dig(text) : null;
  if (!found) return null;
  const rooms = listOf(found['rooms'])
    .flatMap((r) => {
      const kind = KINDS.find((k) => k === r['kind']);
      const name = both(r, 40);
      return kind && name ? [{ kind, name }] : [];
    })
    .slice(0, MOST_ROOMS);
  if (!rooms.length) return null;
  const seen = new Set<string>();
  const team = listOf(found['team'])
    .flatMap((t) => {
      const [id, name] = [slug(t['id']), line(t['name'], 30) || line(t['id'], 30)];
      if (!id || !name || seen.has(id)) return [];
      seen.add(id);
      const where = line(t['room'], 40);
      return [{ id, name, room: rooms.findIndex((r) => [r.name.es, r.name.en].includes(where)) }];
    })
    .slice(0, MOST_TEAM);
  const about = isObject(found['about']) ? both(found['about'], 400) : null;
  const stack = (Array.isArray(found['stack']) ? found['stack'] : [])
    .map((x) => line(x, 24))
    .filter(Boolean)
    .slice(0, 8);
  return { rooms, team, stack, ...(about && { about }) };
}

/** Monta la oficina. De los textos solo pone los que su dueño no haya escrito. `fresh`: el de serie. */
export function applyPlan(project: Project, plan: Plan, fresh: string): void {
  settle(
    project,
    plan.rooms.map(({ kind, name }) => ({ kind, name: name.es })),
  );
  const { rooms, agents } = own(project);
  plan.rooms.forEach(({ name }, i) => {
    const room = rooms[i];
    if (room) room.name = { ...name };
  });
  const taken = new Set<Agent>();
  const free = (fits: (a: Agent) => boolean) => agents.find((a) => !taken.has(a) && fits(a));
  // Quien ya representaba a alguien del equipo sigue siendo él, esté donde esté.
  const known = new Map(plan.team.map((t) => [t.id, agents.find((a) => a.crew === t.id)]));
  for (const a of known.values()) if (a) taken.add(a);
  for (const { id, name, room: at } of plan.team) {
    const room = rooms[at] ?? rooms[0];
    if (!room) break;
    const agent =
      known.get(id) ??
      free((a) => a.room === room.id && !a.crew) ??
      (agents.length < MOST_TEAM ? newAgent(project, name, room.id) : null) ??
      free((a) => !a.crew);
    if (!agent) break;
    taken.add(agent);
    Object.assign(agent, { name, crew: id, room: room.id, role: ROLE_OF[room.kind] });
  }
  if (plan.about && ['', project.name, fresh].includes(project.summary.es.trim())) {
    project.summary = { ...plan.about };
  }
  if (plan.stack.length && !project.stack?.length) put(project, 'stack', [...plan.stack]);
}
