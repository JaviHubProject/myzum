import { firstLine, githubLogin, httpsUrl, repoCard, repoDetails } from '@myzum/shared';
import type { RepoCard, RepoDetails } from '@myzum/shared';
import type { GithubApp } from '../auth/github.ts';
import { at, isId } from './json.ts';

const API = 'https://api.github.com';
const TIMEOUT_MS = 8000;
/** Los de actividad más reciente: una lista más larga no se puede recorrer a ojo. */
const MOST = 100;
/** Un lenguaje que apenas aparece no dice nada del proyecto. */
const SHARE = 0.03;

/**
 * Lo que un repo público ya enseña a cualquiera (ADR 0039). Sin permisos ni tokens de nadie: las claves
 * de la App solo sirven para que GitHub no corte por demasiadas consultas.
 */
export class PublicRepos {
  readonly #app: GithubApp;
  readonly #send: typeof fetch;
  constructor(app: GithubApp, send: typeof fetch) {
    this.#app = app;
    this.#send = send;
  }

  async #get(path: string): Promise<unknown> {
    const { clientId, clientSecret } = this.#app;
    const ask = (who: Record<string, string>) =>
      this.#send(`${API}${path}`, {
        // Una redirección podría llevarse las claves a otro sitio.
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'myzum', ...who },
      });
    try {
      const known = { Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}` };
      let res = await ask(known);
      // Son datos públicos: si no reconoce las claves aquí, se pregunta como cualquiera.
      if (res.status === 401) res = await ask({});
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }

  /** `null` si GitHub no contesta. Solo los suyos: su nombre de usuario puede ser hoy de otra persona. */
  async list(user: { githubUserId: number; login: string }): Promise<RepoCard[] | null> {
    const query = `type=owner&sort=pushed&per_page=${MOST}`;
    const found = await this.#get(`/users/${encodeURIComponent(user.login)}/repos?${query}`);
    if (!Array.isArray(found)) return null;
    return found.flatMap((raw: unknown) => {
      if (!isOwn(raw, user.githubUserId) || at(raw, 'fork') === true) return [];
      const card = repoCard.safeParse({
        id: at(raw, 'id'),
        name: at(raw, 'name'),
        ...text('about', at(raw, 'description'), 200),
        ...text('language', at(raw, 'language'), 24),
      });
      return card.success ? [card.data] : [];
    });
  }

  /** `null` si no existe, no es suyo, no es público o GitHub no contesta: no se dice cuál. */
  async details(id: number, githubUserId: number): Promise<RepoDetails | null> {
    const raw = await this.#get(`/repositories/${id}`);
    if (!isOwn(raw, githubUserId) || at(raw, 'id') !== id) return null;
    const languages = await this.#get(`/repositories/${id}/languages`);
    const name = at(raw, 'name');
    const login = githubLogin.safeParse(at(raw, 'owner', 'login'));
    if (!login.success) return null;
    const site = httpsUrl.safeParse(at(raw, 'homepage'));
    const stack = mainLanguages(languages);
    const details = repoDetails.safeParse({
      id,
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
