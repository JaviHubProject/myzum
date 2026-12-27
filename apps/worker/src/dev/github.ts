import { env } from 'cloudflare:workers';

/**
 * GitHub de mentira para probar la plataforma entera en local (ADR 0016). Solo lo importa
 * src/dev-entry.ts, y solo contesta si `DEV_FAKE_GITHUB` vale `si`. El código con el que se vuelve de
 * "GitHub" dice quién entra: `soy-<id>-<login>`.
 */
const WHO = /^soy-(\d{1,9})-([a-z0-9-]{1,30})$/;

export const devFetch: typeof fetch = async (input, init) => {
  if (Reflect.get(env, 'DEV_FAKE_GITHUB') !== 'si') return fetch(input, init);
  const { url, headers, body, method } = new Request(input, init);
  if (url === 'https://github.com/login/oauth/access_token') {
    const code = new URLSearchParams(await new Response(body).text()).get('code') ?? '';
    return Response.json(WHO.test(code) ? { access_token: code } : { error: 'bad_code' });
  }
  if (url === 'https://api.github.com/user' && method === 'GET') {
    const [, id, login] = WHO.exec(headers.get('Authorization')?.split(' ')[1] ?? '') ?? [];
    return Response.json({ id: Number(id), login, type: 'User' });
  }
  return new Response(null, { status: 204 });
};
