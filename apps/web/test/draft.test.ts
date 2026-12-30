import { CREW_QUIET_MS as SERVER_QUIET_MS, parsePageConfig } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { CREW_QUIET_MS } from '../src/activity.ts';
import {
  arrange,
  bringPrivate,
  bringRepo,
  dropRoom,
  freshId,
  halfRead,
  heldBack,
  hireCrew,
  detach,
  fill,
  sourceFor,
  furnish,
  History,
  housed,
  isBare,
  move,
  newAgent,
  newProject,
  newRoom,
  officeKey,
  own,
  previewOf,
  put,
  starter,
  words,
} from '../src/edit/draft.ts';
import { fieldPath, placeOf } from '../src/edit/panels.ts';
import { EDIT } from '../src/edit/strings.ts';

const valid = (draft: unknown) => {
  const result = parsePageConfig(draft);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
};
const demo = () => starter('ada-demo', 'Mi proyecto');

it('un agente callado se olvida a la vez aquí y en el servidor', () => {
  expect(CREW_QUIET_MS).toBe(SERVER_QUIET_MS);
});

describe('borrador', () => {
  it('pone al equipo de agentes en la oficina, sin repetir puesto ni pasar del tope', () => {
    const { names } = EDIT.es.crew;
    const posts = ['desarrollador', 'jefe', 'qa', 'revisor-seguridad'];
    for (const crowd of [0, 3, 30]) {
      const draft = demo();
      const [project] = draft.projects;
      own(project!);
      for (let i = 0; i < crowd && project!.agents!.length < 12; i++)
        newAgent(project!, `Extra ${i}`);
      hireCrew(project!, names);
      hireCrew(project!, names);
      const hired = project!.agents!.flatMap((a) => a.crew ?? []).sort();
      expect(hired, String(crowd)).toEqual(posts);
      expect(project!.agents!.length).toBeLessThanOrEqual(12);
      expect(valid(draft)).toEqual([]);
    }
  });

  it('la primera ciudad se puede guardar tal cual, sea cual sea el nombre de usuario', () => {
    for (const login of [
      'ada-demo',
      'a',
      '1234',
      'A-Very-Long-Login-With-Thirty-Nine-Char',
      'ÑO',
    ]) {
      expect(
        valid({ ...starter(login, 'Mi proyecto'), version: 1 }).filter(
          (p) => !p.includes('ownerLogin'),
        ),
        login,
      ).toEqual([]);
    }
  });

  it('los ids nuevos valen, no se repiten y nunca son solo cifras', () => {
    expect(freshId('Tienda Ñandú!', [], 'x')).toBe('tienda-nandu');
    expect(freshId('Tienda', ['tienda', 'tienda-2'], 'x')).toBe('tienda-3');
    expect(freshId('2024', [], 'proyecto')).toBe('proyecto-2024');
    expect(freshId('¡¡!!', [], 'agente')).toBe('agente');
    const draft = demo();
    for (let i = 0; i < 4; i++) newProject(draft, 'Mi proyecto');
    expect(valid(draft)).toEqual([]);
  });

  it('un repo se construye y luego se amuebla, sin pisar lo que se haya escrito', () => {
    const draft = starter('ada-demo', null);
    expect(draft.projects).toEqual([]);
    expect(valid(draft)).toEqual([]);
    const repos = [
      { id: 1, name: 'tienda.js' },
      { id: 2, name: 'x'.repeat(100) },
    ];
    const [shop, long] = repos.map((r) => bringRepo(draft, r));
    expect(valid(draft)).toEqual([]);
    expect(long!.name).toHaveLength(60);
    // Sin lo que cuenta GitHub ya vale: si no contesta, el edificio se queda.
    expect(shop).toMatchObject({
      name: 'tienda.js',
      sources: [{ repoId: 1, repoVisibility: 'public', display: { branches: false } }],
    });
    const details = {
      id: 1,
      name: 'tienda.js',
      about: 'Vende cosas.',
      stack: ['TypeScript'],
      links: [{ kind: 'site' as const, url: 'https://tienda.example/' }],
    };
    furnish(shop!, details);
    expect(shop).toMatchObject({ summary: { es: 'Vende cosas.' }, stack: ['TypeScript'] });
    shop!.summary = { es: 'Lo mío' };
    shop!.links = [];
    furnish(shop!, details);
    expect(shop).toMatchObject({ summary: { es: 'Lo mío' }, links: [] });
    // Solo se amuebla el de ese repo, y mientras nadie lo haya tocado.
    expect([isBare(shop!, 1), isBare(long!, 2), isBare(long!, 1)]).toEqual([false, true, false]);
    // Su id se ve en la página: no dice cómo se llama el repo.
    expect(shop!.id).toMatch(/^p-[a-z0-9]+$/);
    expect(valid(draft)).toEqual([]);
    expect([...housed(draft)]).toEqual([1, 2]);
  });

  it('al asociar un repo se rellena lo que falta, y del privado no sale su nombre', () => {
    const facts = {
      about: 'Gestiona equipos.',
      stack: ['Go'],
      links: [{ kind: 'site' as const, url: 'https://equipos.example/' }],
      rooms: ['backend' as const, 'cicd' as const, 'kitchen' as const],
    };
    const draft = demo();
    const hidden = { id: 7, name: 'secreto', private: true, facts };
    const p = newProject(draft, 'Proyecto nuevo');
    p.sources = [sourceFor(hidden)];
    expect(fill(p, hidden, 'Proyecto nuevo')).toBe(true);
    expect(p).toMatchObject({
      name: 'Proyecto nuevo',
      summary: { es: facts.about },
      stack: ['Go'],
    });
    expect(p.rooms?.map((r) => r.kind)).toEqual(['backend', 'cicd', 'kitchen']);
    expect(p.agents?.every((a) => p.rooms?.some((r) => r.id === a.room))).toBe(true);
    expect(JSON.stringify(p)).not.toContain('secreto');
    expect(valid(draft)).toEqual([]);
    // Segunda vez: ya no queda nada que poner.
    expect(fill(p, hidden, 'Proyecto nuevo')).toBe(false);

    // Al separarlo del repo privado se va lo que venía de él; si no se sabe qué era, se oculta.
    const apart = structuredClone(p);
    expect(detach(apart, facts)).toBe(false);
    expect(apart.summary.es).toBe('Proyecto nuevo');
    expect(apart.stack).toBeUndefined();
    expect(detach(apart, undefined)).toBe(true);
    expect(apart.visibility).toBe('hidden');
    // Era público y ya no lo es: hace falta permiso otra vez.
    const turned = structuredClone(p);
    turned.sources = [sourceFor({ ...hidden, private: false })];
    fill(turned, hidden, 'Proyecto nuevo');
    expect(heldBack(turned)).toBe(true);

    const mine = newProject(draft, 'LaPiña');
    mine.summary = { es: 'La mía' };
    own(mine).rooms[0]!.name = { es: 'Mi sala' };
    const rooms = structuredClone(mine.rooms);
    expect(fill(mine, { ...hidden, private: false }, 'Proyecto nuevo')).toBe(true);
    expect(mine).toMatchObject({ name: 'LaPiña', summary: { es: 'La mía' }, stack: ['Go'], rooms });
    const open = newProject(draft, 'Proyecto nuevo');
    fill(open, { ...hidden, private: false }, 'Proyecto nuevo');
    expect(open.name).toBe('secreto');
    expect(fill(open, { id: 8, name: 'x', private: false }, 'Proyecto nuevo')).toBe(false);
  });

  it('el de un repo privado no lleva su nombre, no sale sin permiso y no se da por perdido (ADR 0050)', () => {
    const draft = demo();
    const p = bringPrivate(draft, { id: 9, name: 'secreto', private: true }, 'Proyecto nuevo');
    expect(JSON.stringify(p)).not.toContain('secreto');
    expect(heldBack(p)).toBe(true);
    expect([...housed(draft)]).toContain(9);
    expect(valid(draft)).toEqual([]);
    // Sin descripción parece a medio leer, pero no hay nada público que leer: antes se borraba.
    expect(halfRead(p)).toBeNull();
    const open = bringRepo(draft, { id: 10, name: 'abierto' });
    expect(halfRead(open)).toEqual({ id: 10, name: 'abierto' });
    open.links = [];
    expect(halfRead(open)).toBeNull();
  });

  it('un campo vacío se quita, no se guarda vacío', () => {
    expect(words(' ', '')).toBeUndefined();
    expect(words('Hola', ' ')).toEqual({ es: 'Hola' });
    const page: { tagline?: string } = { tagline: 'x' };
    put(page, 'tagline', undefined);
    expect('tagline' in page).toBe(false);
  });

  it('el orden de la lista es el de la ciudad', () => {
    const draft = demo();
    newProject(draft, 'Dos').order = -1 as never;
    expect(arrange(draft).projects.map((p) => p.name)).toEqual(['Dos', 'Mi proyecto']);
    expect(draft.projects.map((p) => p.order)).toEqual([0, 1]);
    expect(move(draft.projects, 0, 1)).toBe(true);
    expect(draft.projects[1]?.name).toBe('Dos');
    expect(move(draft.projects, 0, -1)).toBe(false);
    expect(move(draft.projects, 0, 2)).toBe(false);
  });

  it('al tocar los personajes, los que se veían pasan a ser suyos y sigue valiendo', () => {
    const draft = demo();
    const [project] = draft.projects;
    const before = previewOf(draft, 'ada', null).projects[0]!;
    const { rooms, agents } = own(project!);
    expect(rooms.length).toBeGreaterThan(3);
    expect(agents.length).toBeGreaterThan(2);
    expect(before.rooms).toBeUndefined();
    const added = newAgent(project!, 'Nuevo');
    expect(project!.agents).toContain(added);
    newRoom(project!, 'frontend', { es: 'Otra' });
    expect(valid(draft)).toEqual([]);
  });

  it('quitar una sala no deja a nadie en la calle ni un proyecto sin salas', () => {
    const draft = demo();
    const project = draft.projects[0]!;
    const { rooms, agents } = own(project);
    const crew = agents.length;
    // Se van quitando hasta que queda una sola en la que trabajar.
    while (rooms.filter((r) => r.kind !== 'kitchen' && r.kind !== 'reception').length > 1) {
      expect(dropRoom(project, agents[0]!.room)).toBe(true);
      expect(valid(draft)).toEqual([]);
    }
    expect(dropRoom(project, rooms[0]!.id)).toBe(false);
    expect(agents).toHaveLength(crew);
  });

  it('la vista previa enseña los ocultos, pero nada de los orígenes ni de la cuenta', () => {
    const draft = demo();
    const project = draft.projects[0]!;
    project.visibility = 'hidden';
    project.sources.push({
      connector: 'github',
      repoId: 987654,
      repoVisibility: 'private',
      privateOptIn: false,
      display: { commitMessages: false, branches: false, authors: false, securityDetails: false },
    });
    draft.page.slug = 'a medio escribir';
    const page = previewOf(draft, 'ada', 2);
    expect(page.projects).toHaveLength(1);
    expect(page.page.slug).toBe('ada');
    expect(page.page.cvFile).toEqual({ pages: 2 });
    expect(JSON.stringify(page)).not.toMatch(/987654|ownerLogin|sources|hidden/);
    expect(heldBack(project)).toBe(true);
  });

  it('cambiar un nombre no vuelve a montar la oficina; cambiar el personaje, sí', () => {
    const draft = demo();
    const { agents } = own(draft.projects[0]!);
    const key = () => officeKey(previewOf(draft, 'ada', null).projects[0]!);
    const before = key();
    agents[0]!.name = 'Otro';
    expect(key()).toBe(before);
    agents[0]!.look = 'robot';
    expect(key()).not.toBe(before);
  });

  it('deshacer junta lo que se escribe seguido en un campo', () => {
    const history = new History();
    const draft = demo();
    const type = (key: string, value: string, at: number) => {
      history.keep(draft, key, at);
      draft.page.displayName = value;
    };
    type('nombre', 'A', 0);
    type('nombre', 'Ad', 200);
    type('nombre', 'Ada', 400);
    type('nombre', 'Ada L', 5000);
    expect(history.back()?.page.displayName).toBe('Ada');
    expect(history.back()?.page.displayName).toBe('ada-demo');
    expect(history.back()).toBeNull();
    expect(history.empty).toBe(true);
  });
});

describe('errores del servidor', () => {
  it('cada uno lleva al panel donde se corrige', () => {
    const draft = demo();
    const { id } = draft.projects[0]!;
    const { agents } = own(draft.projects[0]!);
    const at = (path: string) => placeOf(path, draft);
    expect(at('page.slug')).toEqual({ at: 'home', tab: 'city' });
    expect(at('page.cv.experience.0.from')).toEqual({ at: 'home', tab: 'cv' });
    expect(at('projects.0.tower.color')).toEqual({ at: 'project', id, tab: 'look' });
    expect(at('projects.0.summary.es')).toEqual({ at: 'project', id, tab: 'facts' });
    expect(at('projects.0.agents.1.name')).toEqual({
      at: 'project',
      id,
      tab: 'people',
      agent: agents[1]!.id,
    });
    expect(at('projects')).toEqual({ at: 'home', tab: 'buildings' });
  });

  it('un enlace se señala por su tipo, no por su posición', () => {
    const draft = demo();
    draft.page.links = [
      { kind: 'web', url: 'https://a.example' },
      { kind: 'linkedin', url: 'https://b.example' },
    ];
    expect(fieldPath('page.links.1', draft)).toBe('page.links.linkedin');
    expect(fieldPath('page.links.0.url', draft)).toBe('page.links.web');
    expect(fieldPath('page.links', draft)).toBe('page.links');
    expect(fieldPath('projects.0.name', draft)).toBe('projects.0.name');
  });

  it('los dos idiomas tienen los mismos textos, y ninguno vacío', () => {
    const shape = (o: unknown): unknown =>
      typeof o === 'object' && o !== null
        ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, shape(v)]))
        : typeof o === 'function' || (typeof o === 'string' && o !== '');
    expect(shape(EDIT.en)).toEqual(shape(EDIT.es));
    expect(JSON.stringify(shape(EDIT.es))).not.toContain('false');
  });
});
