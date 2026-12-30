import { isCommon, PRESETS } from '@myzum/engine';
import type {
  AgentRole,
  LocalizedText,
  PageConfig,
  Project,
  PublicPage,
  PublicProject,
  OwnedRepo,
  RepoCard,
  RepoFacts,
  RepoSheet,
  RoomKind,
} from '@myzum/shared';
import { officeOf } from '../office.ts';
import { EDIT } from './strings.ts';

/** Lo que se está editando: la misma config que se guarda, sin nada propio del editor. */
export type Draft = PageConfig;
export type Agent = NonNullable<Project['agents']>[number];
export type Room = NonNullable<Project['rooms']>[number];

/** Pone un campo opcional, o lo quita del todo: el servidor no admite campos vacíos. */
export function put<T extends object, K extends keyof T>(
  to: T,
  key: K,
  value: T[K] | undefined,
): void {
  if (value === undefined) Reflect.deleteProperty(to, key);
  else to[key] = value;
}

/** Texto en dos idiomas: sin el inglés no hay campo, y sin ninguno no hay texto. */
export function words(es: string, en: string): LocalizedText | undefined {
  if (!es.trim() && !en.trim()) return undefined;
  return en.trim() ? { es, en } : { es };
}

/** Id nuevo a partir de un nombre, que no repite ninguno de `taken`. */
export function freshId(name: string, taken: readonly string[], fallback: string): string {
  const base =
    name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32)
      .replace(/-+$/, '') || fallback;
  // Solo cifras no vale como id: podría confundirse con el de un repositorio.
  const start = /^\d+$/.test(base) ? `${fallback}-${base}` : base;
  let id = start;
  for (let n = 2; taken.includes(id); n++) id = `${start}-${n}`;
  return id;
}

/** El orden en pantalla es el de la lista: así subir y bajar es mover un elemento. */
export function arrange(draft: Draft): Draft {
  draft.projects.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
  draft.projects.forEach((p, i) => (p.order = i));
  return draft;
}

export function move<T>(list: T[], from: number, to: number): boolean {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return false;
  const [item] = list.splice(from, 1);
  if (item === undefined) return false;
  list.splice(to, 0, item);
  return true;
}

export function newProject(draft: Draft, name: string, base = name): Project {
  const project: Project = {
    id: freshId(
      base,
      draft.projects.map((p) => p.id),
      'proyecto',
    ),
    name,
    summary: { es: name },
    order: draft.projects.length,
    visibility: 'public',
    preset: 'web-app',
    sources: [],
  };
  draft.projects.push(project);
  return project;
}

type GithubSource = Extract<Project['sources'][number], { connector: 'github' }>;

/** Un repo recién conectado empieza sin enseñar ningún detalle: cada uno se activa a propósito. */
export const sourceFor = (repo: RepoFacts): GithubSource => ({
  connector: 'github',
  repoId: repo.id,
  repoVisibility: repo.private ? 'private' : 'public',
  privateOptIn: false,
  display: { commitMessages: false, branches: false, authors: false, securityDetails: false },
});

/** Los repos que ya tienen edificio. */
export const housed = (draft: Draft): Set<number> =>
  new Set(
    draft.projects.flatMap((p) =>
      p.sources.flatMap((x) => (x.connector === 'github' ? [x.repoId] : [])),
    ),
  );

/** Un edificio para un repo público, aún sin amueblar. */
export function bringRepo(draft: Draft, repo: Pick<RepoFacts, 'id' | 'name'>): Project {
  // El id es público y no cambia: del nombre del repo no se deriva, que puede dejar de enseñarse.
  const [n = 0] = crypto.getRandomValues(new Uint32Array(1));
  const project = newProject(draft, repo.name.slice(0, 60), `p-${n.toString(36)}`);
  project.sources = [sourceFor({ ...repo, private: false })];
  return project;
}

/**
 * Un edificio para un repo privado (ADR 0050). No lleva su nombre, que no se enseña, y no sale hasta que su
 * dueño lo permita.
 */
export function bringPrivate(draft: Draft, repo: OwnedRepo, fresh: string): Project {
  const project = newProject(draft, fresh);
  project.sources = [sourceFor(repo)];
  fill(project, repo, fresh);
  return project;
}

/** Si sigue siendo el edificio de ese repo y nadie le ha puesto nada. */
export const isBare = (project: Project, repoId: number): boolean =>
  project.summary.es === project.name &&
  project.sources.some((s) => s.connector === 'github' && s.repoId === repoId);

/**
 * Se quedó a medio leer: hay que volver a pedirlo. Uno privado nunca: no tiene nada público que leer, y se
 * daría por desaparecido y se quitaría de la ciudad.
 */
export function halfRead(project: Project): RepoCard | null {
  const source = project.sources.find((x) => x.connector === 'github');
  if (source?.repoVisibility !== 'public' || !isBare(project, source.repoId) || project.links) {
    return null;
  }
  return { id: source.repoId, name: project.name };
}

/** Lo que cuenta GitHub de él, sin pisar lo que su dueño haya escrito. `fresh`, el nombre de serie. */
export function furnish(project: Project, d: RepoSheet, fresh = project.name): void {
  if (d.about && ['', project.name, fresh].includes(project.summary.es.trim())) {
    project.summary = { es: d.about };
  }
  if (d.stack && !project.stack?.length) project.stack = [...d.stack];
  if (d.links.length) project.links ??= structuredClone(d.links);
  if (d.parts?.length && untouched(project)) settle(project, d.parts);
  else if (d.rooms) suggest(project, d.rooms);
}

/** Lo mismo al asociar un repo a un edificio que ya estaba. Devuelve si ha puesto algo. */
export function fill(project: Project, repo: OwnedRepo, fresh: string): boolean {
  if (!repo.facts) return false;
  const before = JSON.stringify(project);
  const source = project.sources.find((x) => x.connector === 'github' && x.repoId === repo.id);
  if (source?.connector === 'github' && repo.private && source.repoVisibility === 'public') {
    // Era público y ya no: lo que se traiga de él no sale hasta que su dueño lo permita (T16).
    [source.repoVisibility, source.privateOptIn] = ['private', false];
    // Sus salas pueden llevar el nombre de sus carpetas, que ya no son públicas (ADR 0048).
    for (const room of project.rooms ?? []) {
      room.name = { es: EDIT.es.people.kinds[room.kind], en: EDIT.en.people.kinds[room.kind] };
    }
  }
  // El nombre de un repo privado no se enseña: el del edificio lo pone su dueño.
  if (!repo.private && project.name === fresh) project.name = repo.name.slice(0, 60);
  furnish(project, repo.facts, fresh);
  return JSON.stringify(project) !== before;
}

/**
 * Al separar un edificio de un repo privado, se va con él lo que se rellenó y nadie ha cambiado. Si no se
 * sabe qué era, el edificio se oculta. Devuelve si se ha ocultado.
 */
export function detach(project: Project, facts: RepoSheet | undefined): boolean {
  if (!facts) {
    project.visibility = 'hidden';
    return true;
  }
  if (project.summary.es === facts.about) project.summary = { es: project.name };
  if (JSON.stringify(project.stack) === JSON.stringify(facts.stack))
    put(project, 'stack', undefined);
  return false;
}

type Parts = NonNullable<RepoSheet['parts']>;
/** Nadie ha cambiado ni las salas ni los personajes. */
function untouched(project: Project): boolean {
  const factory = structuredClone(project);
  delete factory.rooms;
  delete factory.agents;
  const usual = own(factory);
  const same = (now: unknown, was: unknown) =>
    now === undefined || JSON.stringify(now) === JSON.stringify(was);
  return same(project.rooms, usual.rooms) && same(project.agents, usual.agents);
}

/**
 * Una sala por cada parte de verdad del proyecto, con su nombre (ADR 0048). Los personajes se quedan:
 * cada uno va a una sala de lo suyo, y a las que queden vacías llega alguien.
 */
export function settle(project: Project, parts: Parts): void {
  const { rooms, agents } = own(project);
  const free = [...rooms];
  /** Si ya había una sala de ese tipo se aprovecha, con sus muebles. */
  const reuse = (kind: RoomKind) => {
    const at = free.findIndex((r) => r.kind === kind);
    return at < 0 ? undefined : free.splice(at, 1)[0];
  };
  const ids: string[] = [];
  const next: Room[] = parts.map(({ kind, name }) => {
    const was = reuse(kind);
    const id = was?.id ?? freshId(name, [...rooms.map((r) => r.id), ...ids], 'sala');
    ids.push(id);
    return { ...(was?.items && { items: was.items }), id, kind, name: { es: name } };
  });
  // El comedor y la recepción no son departamentos: se quedan como estén.
  next.push(...rooms.filter((r) => isCommon(r.kind)).slice(0, 12 - next.length));
  const left = [...agents];
  const crew: Agent[] = [];
  const take = (wanted: (a: Agent) => boolean) => {
    const at = left.findIndex(wanted);
    return at < 0 ? undefined : left.splice(at, 1)[0];
  };
  const work = next.filter((r) => !isCommon(r.kind));
  for (const room of work) {
    const who = take((a) => a.room === room.id) ?? take((a) => a.role === ROLE_OF[room.kind]);
    if (who) crew.push({ ...who, room: room.id });
  }
  for (const who of left) {
    const empty = work.find((r) => !crew.some((a) => a.room === r.id));
    const same = work.find((r) => ROLE_OF[r.kind] === who.role);
    const room = empty ?? same ?? work[0];
    if (room) crew.push({ ...who, room: room.id });
  }
  project.rooms = next;
  project.agents = crew;
}

/** Deja solo las salas que tienen sentido, si nadie ha tocado la oficina. */
function suggest(project: Project, kinds: readonly RoomKind[]): void {
  if (!untouched(project)) return;
  const factory = structuredClone(project);
  delete factory.rooms;
  delete factory.agents;
  const usual = own(factory);
  const rooms = usual.rooms.filter((x) => kinds.includes(x.kind));
  if (rooms.length === usual.rooms.length || !rooms.some((x) => !isCommon(x.kind))) return;
  project.rooms = rooms;
  project.agents = usual.agents.filter((x) => rooms.some((room) => room.id === x.room));
}

/** Primera ciudad de quien aún no tiene. Sin nombre de proyecto, un solar vacío. */
export function starter(login: string, projectName: string | null): Draft {
  const slug = freshId(login, [], 'mi-ciudad').slice(0, 32);
  const draft: Draft = {
    version: 1,
    page: {
      slug: slug.length < 3 ? `ciudad-${slug}` : slug,
      displayName: login,
      ownerLogin: login,
      title: { es: `Los proyectos de ${login}`, en: `${login}'s projects` },
      theme: {
        bgFrom: '#3b1a66',
        bgTo: '#0f0819',
        accent: '#ffd24a',
        font: 'outfit',
      },
    },
    visitors: {
      defaultMode: 'sim',
      reception: { enabledIn: { full: true, safe: true, sim: false }, showNames: false },
    },
    projects: [],
  };
  if (projectName !== null) newProject(draft, projectName);
  return draft;
}

const publicProjectOf = (p: Project): PublicProject => ({
  id: p.id,
  name: p.name,
  summary: p.summary,
  preset: p.preset,
  ...(p.links && { links: p.links }),
  ...(p.stack && { stack: p.stack }),
  ...(p.tower && { tower: p.tower }),
  ...(p.rooms && { rooms: p.rooms }),
  ...(p.agents && { agents: p.agents }),
});

/**
 * Lo que se dibuja mientras se edita. Al contrario que la página pública, enseña también los
 * proyectos ocultos: si no, no se podrían editar mirándolos. Nunca sale del navegador. `slug` es la
 * dirección ya guardada: la que se está escribiendo puede no valer todavía.
 */
export function previewOf(draft: Draft, slug: string, cvPages: number | null): PublicPage {
  const { page, visitors } = draft;
  return {
    mode: visitors.defaultMode,
    page: {
      slug,
      displayName: page.displayName,
      title: page.title,
      ...(page.tagline && { tagline: page.tagline }),
      ...(page.links && { links: page.links }),
      ...(page.cv && { cv: page.cv }),
      ...(cvPages && { cvFile: { pages: cvPages } }),
      theme: page.theme,
      defaultMode: visitors.defaultMode,
    },
    projects: draft.projects.map(publicProjectOf),
  };
}

/** Un repositorio privado sin permiso explícito: el proyecto no sale aunque sea "visible". */
export const heldBack = (p: Project): boolean =>
  p.sources.some(
    (s) => s.connector === 'github' && s.repoVisibility === 'private' && !s.privateOptIn,
  );

/** Las salas y los agentes que se ven, ya como propios del proyecto para poder cambiarlos. */
export function own(project: Project): { rooms: Room[]; agents: Agent[] } {
  if (project.rooms && project.agents) return { rooms: project.rooms, agents: project.agents };
  const shown = officeOf(publicProjectOf(project));
  project.rooms ??= shown.map(({ id, kind, name }) => ({ id, kind, name: { ...name } }));
  project.agents ??= shown.flatMap((room) =>
    room.agents.map((a) => ({
      id: a.id,
      role: a.role,
      name: a.name,
      room: room.id,
      ...(a.look && { look: a.look }),
    })),
  );
  return { rooms: project.rooms, agents: project.agents };
}

/** El papel de quien trabaja en cada sala. */
export const ROLE_OF: Record<RoomKind, AgentRole> = {
  frontend: 'frontend',
  backend: 'backend',
  database: 'data',
  auth: 'security',
  cicd: 'devops',
  security: 'security',
  testing: 'frontend',
  infra: 'devops',
  mobile: 'frontend',
  design: 'frontend',
  docs: 'observability',
  ai: 'data',
  kitchen: 'observability',
  reception: 'observability',
};

/** Agente nuevo, en la sala que se diga o en la que tenga menos gente. */
export function newAgent(project: Project, name: string, where?: string): Agent | null {
  const { rooms, agents } = own(project);
  const crowd = (id: string) => agents.filter((a) => a.room === id).length;
  const work = rooms.filter((r) => !isCommon(r.kind));
  const [quiet] = (work.length ? work : [...rooms]).sort((a, b) => crowd(a.id) - crowd(b.id));
  const room = rooms.find((r) => r.id === where) ?? quiet;
  if (!room) return null;
  const agent: Agent = {
    id: freshId(
      name,
      agents.map((a) => a.id),
      'agente',
    ),
    role: ROLE_OF[room.kind],
    name,
    room: room.id,
  };
  agents.push(agent);
  return agent;
}

/** El equipo de quien trabaja con Claude Code: cada puesto, un personaje (ADR 0045). */
const CREW = [
  { crew: 'jefe', role: 'devops', kind: 'cicd', look: 'robot' },
  { crew: 'desarrollador', role: 'backend', kind: 'backend', look: undefined },
  { crew: 'qa', role: 'frontend', kind: 'frontend', look: undefined },
  { crew: 'revisor-seguridad', role: 'security', kind: 'security', look: undefined },
] as const;
export type CrewNames = Record<(typeof CREW)[number]['crew'], string>;

/** Da un personaje a cada puesto que no lo tenga: el que ya está en su sala o, si no, uno nuevo. */
export function hireCrew(project: Project, names: CrewNames): void {
  const { rooms, agents } = own(project);
  for (const { crew, role, kind, look } of CREW) {
    if (agents.some((a) => a.crew === crew)) continue;
    const room = rooms.find((r) => r.kind === kind);
    const agent =
      agents.find((a) => a.role === role && !a.crew) ??
      (agents.length < 12 ? newAgent(project, names[crew], room?.id) : null) ??
      agents.find((a) => !a.crew);
    if (!agent) return;
    Object.assign(agent, { crew, role, name: names[crew] });
    if (look) agent.look = look;
  }
}

export function newRoom(project: Project, kind: RoomKind, name: LocalizedText): Room {
  const { rooms } = own(project);
  const room: Room = {
    id: freshId(
      kind,
      rooms.map((r) => r.id),
      'sala',
    ),
    kind,
    name,
  };
  rooms.push(room);
  return room;
}

/** Quien estaba en una sala pasa a otra en la que se trabaje. */
function rehouse({ rooms, agents }: ReturnType<typeof own>, from: string): void {
  const next = rooms.find((r) => r.id !== from && !isCommon(r.kind));
  for (const a of agents) if (a.room === from && next) a.room = next.id;
}

/** Cambia el tipo de una sala, y su nombre si seguía siendo el de serie. Siempre queda una de trabajo. */
export function retype(
  project: Project,
  room: Room,
  kind: RoomKind,
  names: (kind: RoomKind) => LocalizedText,
): boolean {
  const all = own(project);
  const alone = !all.rooms.some((r) => r.id !== room.id && !isCommon(r.kind));
  if (isCommon(kind) && alone) return false;
  const factory = PRESETS['web-app']?.rooms.find((r) => r.kind === room.kind);
  if ([names(room.kind).es, factory?.name.es].includes(room.name.es)) room.name = names(kind);
  room.kind = kind;
  // Los muebles eran de la otra: empieza con los suyos.
  put(room, 'items', undefined);
  // En las zonas comunes no trabaja nadie.
  if (isCommon(kind)) rehouse(all, room.id);
  return true;
}

/** Quita una sala; quien trabajaba en ella pasa a otra. No deja un proyecto sin salas de trabajo. */
export function dropRoom(project: Project, id: string): boolean {
  const all = own(project);
  if (!all.rooms.some((r) => r.id !== id && !isCommon(r.kind))) return false;
  rehouse(all, id);
  const at = all.rooms.findIndex((r) => r.id === id);
  if (at >= 0) all.rooms.splice(at, 1);
  return at >= 0;
}

/** Lo que obliga a volver a montar la oficina. Los nombres no: van en etiquetas aparte. */
export const officeKey = (p: PublicProject): string =>
  JSON.stringify([
    p.preset,
    p.rooms?.map((r) => [r.id, r.kind, r.items]),
    p.agents?.map((a) => [a.id, a.role, a.look, a.room]),
  ]);

/** Deshacer: lo que se escribe seguido en un mismo campo cuenta como un solo paso. */
export class History {
  readonly #past: string[] = [];
  #key = '';
  #at = 0;

  get empty(): boolean {
    return !this.#past.length;
  }

  /** Antes de cambiar nada. `key` es el campo, o vacío si es un cambio suelto. */
  keep(draft: Draft, key: string, now: number): void {
    const typing = key !== '' && key === this.#key && now - this.#at < 1500;
    [this.#key, this.#at] = [key, now];
    if (typing) return;
    this.#past.push(JSON.stringify(draft));
    if (this.#past.length > 60) this.#past.shift();
  }

  back(): Draft | null {
    this.#key = '';
    const last = this.#past.pop();
    return last === undefined ? null : (JSON.parse(last) as Draft);
  }
}
