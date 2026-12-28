import { firstLine, githubLogin, httpsUrl, repoDetails } from '@myzum/shared';
import type { RepoCard, RepoDetails } from '@myzum/shared';
import type { GithubApp } from '../auth/github.ts';
import { at, isId } from './json.ts';

const API = 'https://api.github.com';
const TIMEOUT_MS = 8000;
/** Los de actividad más reciente: una lista más larga no se puede recorrer a ojo. */
const MOST = 100;
/** Un lenguaje que apenas aparece no dice nada del proyecto. */
const SHARE = 0.03;

/** Quién pregunta: la App con sus claves, o la persona que está entrando, con su token de un solo uso. */
export type Asker = GithubApp | { token: string };
/** GitHub no ha contestado: no es lo mismo que decir que no. */
export const SILENT = Symbol('silent');

/**
 * Lo que un repo público ya enseña a cualquiera (ADR 0039, 0040). Identificarse solo sirve para que
 * GitHub no corte por demasiadas consultas.
 */
export class PublicRepos {
  readonly #auth: string;
  readonly #send: typeof fetch;
  readonly #timeout: number;
  constructor(who: Asker, send: typeof fetch, timeout = TIMEOUT_MS) {
    this.#timeout = timeout;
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
        signal: AbortSignal.timeout(this.#timeout),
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
      return detailsOf(raw, text('language', at(raw, 'language'), 24).language) ?? [];
    });
  }

  /** `null` si no existe, no es suyo o no es público: no se dice cuál. */
  async details(id: number, githubUserId: number): Promise<RepoDetails | null | typeof SILENT> {
    const raw = await this.#get(`/repositories/${id}`);
    if (raw === SILENT) return SILENT;
    if (!isOwn(raw, githubUserId) || at(raw, 'id') !== id) return null;
    const languages = await this.#get(`/repositories/${id}/languages`);
    const main = text('language', at(raw, 'language'), 24).language;
    return detailsOf(raw, ...(languages === SILENT ? [main] : mainLanguages(languages)));
  }
}

/** Lo que sale en la lista para elegir. */
export function cardOf({ id, name, about, stack }: RepoDetails): RepoCard {
  const [language] = stack ?? [];
  return { id, name, ...text('about', about, 200), ...(language && { language }) };
}

function detailsOf(raw: unknown, ...languages: (string | undefined)[]): RepoDetails | null {
  const name = at(raw, 'name');
  const login = githubLogin.safeParse(at(raw, 'owner', 'login'));
  if (!login.success) return null;
  const site = httpsUrl.safeParse(at(raw, 'homepage'));
  const stack = languages.filter(Boolean);
  const details = repoDetails.safeParse({
    id: at(raw, 'id'),
    name,
    ...text('about', at(raw, 'description'), 400),
    ...(stack.length && { stack }),
    links: [
      { kind: 'code', url: `https://github.com/${login.data}/${String(name)}` },
      ...(site.success ? [{ kind: 'site', url: site.data }] : []),
    ],
  });
  return details.success ? details.data : null;
}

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
