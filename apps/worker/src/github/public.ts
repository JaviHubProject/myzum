import { firstLine, githubLogin, httpsUrl, repoDetails, repoFacts, repoSheet } from '@myzum/shared';
import type { OwnedRepo, RepoCard, RepoDetails, RoomKind } from '@myzum/shared';
import type { GithubApp } from '../auth/github.ts';
import { at, isId } from './json.ts';

const API = 'https://api.github.com';
const TIMEOUT_MS = 8000;
/** Los de actividad más reciente: una lista más larga no se puede recorrer a ojo. */
const MOST = 100;
/** Repos conectados de los que se leen los datos al entrar, y de cuántos también los lenguajes. */
const CONNECTED = { repos: 50, languages: 12 };
/** Un lenguaje que apenas aparece no dice nada del proyecto. */
const SHARE = 0.03;

/** Quién pregunta: la App con sus claves, o la persona que está entrando, con su token de un solo uso. */
export type Asker = GithubApp | { token: string };
/** Los repos en los que alguien tiene la App. `whole`, si están todos. */
export interface Connected {
  installationId: number | null;
  repos: OwnedRepo[];
  whole: boolean;
}
/** GitHub no ha contestado: no es lo mismo que decir que no. */
export const SILENT = Symbol('silent');

/**
 * Lo que un repo público ya enseña a cualquiera (ADR 0039, 0040). Identificarse solo sirve para que
 * GitHub no corte por demasiadas consultas.
 */
export class PublicRepos {
  readonly #auth: string;
  readonly #send: typeof fetch;
  readonly #until: AbortSignal | undefined;
  /** `until` corta todas las consultas a la vez, para no retrasar a quien entra. */
  constructor(who: Asker, send: typeof fetch, until?: AbortSignal) {
    this.#until = until;
    this.#auth =
      'token' in who
        ? `Bearer ${who.token}`
        : `Basic ${btoa(`${who.clientId}:${who.clientSecret}`)}`;
    this.#send = send;
  }

  async #get(path: string): Promise<unknown> {
    const ask = async (auth: Record<string, string>) => {
      const res = await this.#send(`${API}${path}`, {
        // Una redirección podría llevarse las claves a otro sitio.
        redirect: 'manual',
        signal: this.#until ?? AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'myzum', ...auth },
      });
      // Solo el número: ni de quién era la pregunta ni qué ha dicho.
      if (!res.ok && res.status !== 404) console.error('github_refused', { status: res.status });
      return res;
    };
    try {
      let res = await ask({ Authorization: this.#auth });
      // Son datos públicos: si no acepta esas claves, se pregunta como cualquiera.
      if ([401, 403, 429].includes(res.status)) res = await ask({});
      if (res.status === 404) return null;
      return res.ok ? await res.json() : SILENT;
    } catch {
      return SILENT;
    }
  }

  /** `null` si GitHub no contesta. Solo los suyos: su nombre de usuario puede ser hoy de otra persona. */
  async list(user: { githubUserId: number; login: string }): Promise<RepoDetails[] | null> {
    const query = `type=owner&sort=pushed&per_page=${MOST}`;
    const found = await this.#get(`/users/${encodeURIComponent(user.login)}/repos?${query}`);
    if (!Array.isArray(found)) return null;
    return found.flatMap((raw: unknown) => {
      if (!isOwn(raw, user.githubUserId) || at(raw, 'fork') === true) return [];
      return detailsOf(raw, null) ?? [];
    });
  }

  /** `null` si no existe, no es suyo o no es público: no se dice cuál. */
  async details(id: number, githubUserId: number): Promise<RepoDetails | null | typeof SILENT> {
    const raw = await this.#get(`/repositories/${id}`);
    if (raw === SILENT) return SILENT;
    if (!isOwn(raw, githubUserId) || at(raw, 'id') !== id) return null;
    return detailsOf(raw, await this.#get(`/repositories/${id}/languages`));
  }

  /**
   * Los repos en los que esa persona ha instalado la App, privados incluidos, con lo que puede querer
   * contar de ellos (ADR 0042). Solo sirve con su propio token. `null` si GitHub no contesta.
   */
  async connected(githubUserId: number): Promise<Connected | null> {
    const all = await this.#get('/user/installations?per_page=100');
    if (!Array.isArray(at(all, 'installations'))) return null;
    const mine = listOf(all, 'installations').find((i) => at(i, 'account', 'id') === githubUserId);
    // Contesta y no está: ya no hay nada conectado, que no es lo mismo que callar.
    if (!mine) return { installationId: null, repos: [], whole: true };
    const installationId = at(mine, 'id');
    if (!isId(installationId)) return null;
    const path = `/user/installations/${installationId}/repositories?per_page=${CONNECTED.repos}`;
    const page = await this.#get(path);
    if (!Array.isArray(at(page, 'repositories'))) return null;
    const found = listOf(page, 'repositories').flatMap((raw) => {
      const [id, name, hidden] = [at(raw, 'id'), at(raw, 'name'), at(raw, 'private')];
      const facts = repoFacts.safeParse({ id, name, private: hidden });
      return facts.success && at(raw, 'owner', 'id') === githubUserId
        ? [{ raw, ...facts.data }]
        : [];
    });
    const repos = await Promise.all(
      found.map(async ({ raw, ...repo }, k): Promise<OwnedRepo> => {
        const languages =
          k < CONNECTED.languages ? await this.#get(`/repositories/${repo.id}/languages`) : null;
        const { about, stack, links, rooms } = detailsOf(raw, languages) ?? {};
        const facts = repoSheet.safeParse({ about, stack, links, rooms });
        return facts.success ? { ...repo, facts: facts.data } : repo;
      }),
    );
    const total = at(page, 'total_count');
    const whole = typeof total === 'number' && total <= CONNECTED.repos;
    return { installationId, repos, whole };
  }
}

/** Lo que sale en la lista para elegir. */
export function cardOf({ id, name, about, stack }: RepoDetails): RepoCard {
  const [language] = stack ?? [];
  return { id, name, ...text('about', about, 200), ...(language && { language }) };
}

/** `languages`, lo que dice GitHub de cada uno; si no se sabe, queda el principal. */
function detailsOf(raw: unknown, languages: unknown): RepoDetails | null {
  const name = at(raw, 'name');
  const login = githubLogin.safeParse(at(raw, 'owner', 'login'));
  if (!login.success) return null;
  // De un repo privado no se da ninguna dirección: suelen llevar su nombre, y aún no se ha enseñado.
  const open = at(raw, 'private') === false;
  const site = httpsUrl.safeParse(open ? at(raw, 'homepage') : null);
  const known = mainLanguages(languages);
  const main = text('language', at(raw, 'language'), 24).language;
  const stack = known.length ? known : [main].filter(Boolean);
  const rooms = roomsFor(languages);
  const details = repoDetails.safeParse({
    id: at(raw, 'id'),
    name,
    ...text('about', at(raw, 'description'), 400),
    ...(stack.length && { stack }),
    links: [
      ...(open ? [{ kind: 'code', url: `https://github.com/${login.data}/${String(name)}` }] : []),
      ...(site.success ? [{ kind: 'site', url: site.data }] : []),
    ],
    ...(rooms.length && { rooms }),
  });
  return details.success ? details.data : null;
}

const SCRIPT = ['TypeScript', 'JavaScript'];
const SCREEN = new Set([
  ...SCRIPT,
  ...['HTML', 'CSS', 'SCSS', 'Vue', 'Svelte', 'Astro', 'Swift', 'Kotlin', 'Dart', 'GDScript'],
]);
const SERVER = new Set([
  ...SCRIPT,
  ...['Python', 'Go', 'Rust', 'Java', 'Kotlin', 'C#', 'PHP', 'Ruby', 'Elixir', 'Scala', 'C', 'C++'],
]);
const DATA = new Set(['PLpgSQL', 'TSQL', 'PLSQL', 'SQLPL', 'Jupyter Notebook', 'R']);

/**
 * Qué salas le van a un proyecto, por sus lenguajes: es lo único que se puede saber sin leer su código.
 * Solo es una propuesta. CI/CD, seguridad, comedor y recepción van siempre: ahí llegan los avisos y la gente.
 */
function roomsFor(languages: unknown): RoomKind[] {
  if (typeof languages !== 'object' || languages === null) return [];
  const all = Object.keys(languages);
  const [screen, server, data] = [SCREEN, SERVER, DATA].map((kind) => all.some((l) => kind.has(l)));
  if (!screen && !server && !data) return [];
  return [
    ...(screen ? (['frontend'] as const) : []),
    ...(server ? (['backend', 'auth'] as const) : []),
    ...(server || data ? (['database'] as const) : []),
    ...(['cicd', 'security', 'kitchen', 'reception'] as const),
  ];
}

const listOf = (value: unknown, key: string): unknown[] => {
  const list = at(value, key);
  return Array.isArray(list) ? list : [];
};

/** Público y de esa persona, según GitHub. */
const isOwn = (raw: unknown, githubUserId: number): boolean =>
  isId(at(raw, 'id')) && at(raw, 'private') === false && at(raw, 'owner', 'id') === githubUserId;

function text<K extends string>(key: K, value: unknown, max: number): Partial<Record<K, string>> {
  const clean = typeof value === 'string' ? firstLine(value, max) : '';
  return clean ? ({ [key]: clean } as Partial<Record<K, string>>) : {};
}

/** Los lenguajes con más código, primero el que más. */
function mainLanguages(value: unknown): string[] {
  if (typeof value !== 'object' || value === null) return [];
  const all = Object.entries(value).filter(
    (e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0,
  );
  const total = all.reduce((sum, [, bytes]) => sum + bytes, 0);
  return all
    .filter(([, bytes]) => bytes / total >= SHARE)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .flatMap(([name]) => firstLine(name, 24) || []);
}
