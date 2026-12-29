import { firstLine, githubLogin, httpsUrl, repoDetails, repoFacts, repoSheet } from '@myzum/shared';
import type { OwnedRepo, RepoCard, RepoDetails, RoomKind } from '@myzum/shared';
import type { GithubApp } from '../auth/github.ts';
import { at, isId } from './json.ts';
import { NESTS, partsOf } from './parts.ts';
import type { Part } from './parts.ts';

const API = 'https://api.github.com';
const TIMEOUT_MS = 8000;
/** Los de actividad más reciente: una lista más larga no se puede recorrer a ojo. */
const MOST = 100;
/**
 * Repos conectados de los que se leen los datos al entrar, y de cuántos también los lenguajes. Con lo que cuesta cada cosa caben en las 50 consultas que deja el plan gratuito por petición: 12 de
 * lenguajes y 5 por cada repo del que se miran las carpetas.
 */
const CONNECTED = { repos: 50, languages: 12, folders: 3 };
/** Carpetas contenedoras que se abren de un repo. */
const INNER = 3;
/** Con miles de archivos en la raíz, leer la lista gastaría el tiempo de la petición entera. */
const MOST_LISTING = 200_000;
/** Una sola vez, vaya como vaya. */
const once = { again: false } as const;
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

  /**
   * `again`: si no acepta las claves, preguntar como cualquiera, que son datos públicos. Al leer muchos
   * repos no: el doble de consultas no cabe en las que deja el plan gratuito, y la última es la que
   * retira el token. `most`: una respuesta más larga se da por no contestada.
   */
  async #get(path: string, { again = true, most = Infinity } = {}): Promise<unknown> {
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
      if (again && [401, 403, 429].includes(res.status)) res = await ask({});
      if (res.status === 404) return null;
      if (!res.ok) return SILENT;
      if (most === Infinity) return await res.json();
      const text = await shortText(res, most);
      return text === null ? SILENT : JSON.parse(text);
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

  /**
   * Las partes de un repo público, por el nombre de sus carpetas principales, que ve cualquiera. De uno
   * privado no se pide nada: la App no tiene permiso para leer el código (ADR 0007). `null` si no se
   * han mirado o si GitHub ha contestado a medias: media lista parecería el proyecto entero.
   */
  async #parts(id: number, open: boolean, again = true): Promise<Part[] | null> {
    if (!open) return null;
    let whole = true;
    const list = async (path: string) => {
      const options = { again, most: MOST_LISTING };
      const found = await this.#get(`/repositories/${id}/contents/${path}`, options);
      if (found === SILENT) whole = false;
      return Array.isArray(found) ? found.filter((x: unknown) => at(x, 'type') === 'dir') : [];
    };
    const names = (dirs: readonly unknown[]) =>
      dirs.map((d) => at(d, 'name')).filter((n): n is string => typeof n === 'string');
    const [top, flows] = await Promise.all([
      list('').then(names),
      this.#get(`/repositories/${id}/actions/workflows?per_page=30`, { again }),
    ]);
    // En un monorepo, las partes de verdad están un nivel más abajo.
    const nests = top.filter((n) => NESTS.includes(n)).slice(0, INNER);
    const inner = await Promise.all(nests.map((n) => list(n).then(names)));
    const workflows = listOf(flows, 'workflows').map((w) => at(w, 'name'));
    if (flows === SILENT) whole = false;
    return whole ? partsOf([...inner.flat(), ...top], workflows) : null;
  }

  /** `null` si no existe, no es suyo o no es público: no se dice cuál. */
  async details(id: number, githubUserId: number): Promise<RepoDetails | null | typeof SILENT> {
    const raw = await this.#get(`/repositories/${id}`);
    if (raw === SILENT) return SILENT;
    if (!isOwn(raw, githubUserId) || at(raw, 'id') !== id) return null;
    const [languages, parts] = await Promise.all([
      this.#get(`/repositories/${id}/languages`),
      this.#parts(id, true),
    ]);
    return detailsOf(raw, languages, parts);
  }

  /**
   * Los repos en los que esa persona ha instalado la App, privados incluidos, con lo que puede querer
   * contar de ellos (ADR 0042). Solo sirve con su propio token. `null` si GitHub no contesta.
   */
  async connected(githubUserId: number): Promise<Connected | null> {
    const all = await this.#get('/user/installations?per_page=100', once);
    if (!Array.isArray(at(all, 'installations'))) return null;
    const mine = listOf(all, 'installations').find((i) => at(i, 'account', 'id') === githubUserId);
    // Contesta y no está: ya no hay nada conectado, que no es lo mismo que callar.
    if (!mine) return { installationId: null, repos: [], whole: true };
    const installationId = at(mine, 'id');
    if (!isId(installationId)) return null;
    const path = `/user/installations/${installationId}/repositories?per_page=${CONNECTED.repos}`;
    const page = await this.#get(path, once);
    if (!Array.isArray(at(page, 'repositories'))) return null;
    const found = listOf(page, 'repositories').flatMap((raw) => {
      const [id, name, hidden] = [at(raw, 'id'), at(raw, 'name'), at(raw, 'private')];
      const facts = repoFacts.safeParse({ id, name, private: hidden });
      return facts.success && at(raw, 'owner', 'id') === githubUserId
        ? [{ raw, ...facts.data }]
        : [];
    });
    // GitHub no los da por actividad. Y uno privado no gasta el sitio de las carpetas: no se miran.
    const pushed = ({ raw }: { raw: unknown }) => String(at(raw, 'pushed_at') ?? '');
    const recent = found.toSorted((a, b) => pushed(b).localeCompare(pushed(a)));
    const ids = (list: typeof found, most: number) => new Set(list.slice(0, most).map((r) => r.id));
    const spoken = ids(recent, CONNECTED.languages);
    const open = ids(
      recent.filter((r) => !r.private),
      CONNECTED.folders,
    );
    const repos = await Promise.all(
      found.map(async ({ raw, ...repo }): Promise<OwnedRepo> => {
        const [languages, inside] = await Promise.all([
          spoken.has(repo.id) ? this.#get(`/repositories/${repo.id}/languages`, once) : null,
          this.#parts(repo.id, open.has(repo.id), false),
        ]);
        const { about, stack, links, rooms, parts } = detailsOf(raw, languages, inside) ?? {};
        const facts = repoSheet.safeParse({ about, stack, links, rooms, parts });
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
function detailsOf(
  raw: unknown,
  languages: unknown,
  parts: readonly Part[] | null = null,
): RepoDetails | null {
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
    // Vacía también cuenta: se ha mirado y no dice nada.
    ...(parts && { parts }),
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

/** El texto de una respuesta, o `null` si pasa de `most` bytes: se deja de leer ahí. */
async function shortText(res: Response, most: number): Promise<string | null> {
  if (!res.body) return '';
  const decoder = new TextDecoder();
  let [text, size] = ['', 0];
  for await (const chunk of res.body as ReadableStream<Uint8Array>) {
    size += chunk.byteLength;
    if (size > most) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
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
