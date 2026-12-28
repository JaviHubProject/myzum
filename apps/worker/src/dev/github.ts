import { env } from 'cloudflare:workers';

/**
 * GitHub de mentira para probar la plataforma entera en local (ADR 0016). Solo lo importa
 * src/dev-entry.ts, y solo contesta si `DEV_FAKE_GITHUB` vale `si`. El código con el que se vuelve de
 * "GitHub" dice quién entra: `soy-<id>-<login>`.
 */
const WHO = /^soy-(\d{1,9})-([a-z0-9-]{1,30})$/;

/** Tres repos públicos para cualquiera, con ids que no chocan entre personas. */
const REPOS = [
  { name: 'brujula', description: 'Orienta a quien se pierde.', language: 'TypeScript' },
  { name: 'faro', description: null, language: 'Go' },
  { name: 'marea', description: 'Avisa de la marea.', language: 'Rust', fork: true },
];
/** A quien se llama así se le encuentra la App ya instalada en un repo privado. */
const CONNECTED = 'mia';
function connected(url: string, who: string): unknown {
  const [, id, login] = WHO.exec(who) ?? [];
  const mine = login === CONNECTED ? [{ id: 9000, account: { id: Number(id) } }] : [];
  if (/\/user\/installations\?/.test(url)) return { installations: mine };
  if (!url.includes('/user/installations/9000/repositories')) return null;
  const repo = {
    ...REPOS[0],
    id: 990_900,
    name: 'taller-secreto',
    private: true,
    description: 'Ordena un taller.',
    owner: { id: Number(id), login },
  };
  return { repositories: [repo] };
}
const people = new Map<string, string>();
function publicRepo(url: string): unknown {
  const repo = (owner: number, login: string, i: number) => ({
    ...REPOS[i],
    id: owner * 100 + i,
    private: false,
    owner: { id: owner, login },
    homepage: i ? '' : 'https://brujula.example',
  });
  const login = /\/users\/([a-z0-9-]+)\/repos/.exec(url)?.[1];
  if (login) {
    const id = Number(people.get(login) ?? 0);
    return REPOS.map((_, i) => repo(id, login, i));
  }
  const [, id, part] = /\/repositories\/(\d+)(\/languages)?$/.exec(url) ?? [];
  if (id === undefined) return null;
  if (part) return { TypeScript: 9000, CSS: 900, Shell: 10 };
  const owner = Math.floor(Number(id) / 100);
  const who = [...people].find(([, n]) => Number(n) === owner)?.[0] ?? '';
  return repo(owner, who, Number(id) % 100);
}

export const devFetch: typeof fetch = async (input, init) => {
  if (Reflect.get(env, 'DEV_FAKE_GITHUB') !== 'si') return fetch(input, init);
  const { url, headers, body, method } = new Request(input, init);
  if (url === 'https://github.com/login/oauth/access_token') {
    const code = new URLSearchParams(await new Response(body).text()).get('code') ?? '';
    return Response.json(WHO.test(code) ? { access_token: code } : { error: 'bad_code' });
  }
  if (url === 'https://api.github.com/user' && method === 'GET') {
    const [, id, login] = WHO.exec(headers.get('Authorization')?.split(' ')[1] ?? '') ?? [];
    if (id && login) people.set(login, id);
    return Response.json({ id: Number(id), login, type: 'User' });
  }
  const who = headers.get('Authorization')?.split(' ')[1] ?? '';
  const found = connected(url, who) ?? publicRepo(url);
  if (found) return Response.json(found);
  return new Response(null, { status: 204 });
};
