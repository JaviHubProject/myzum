import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadMe, signOut } from '../src/account.ts';
import type { Me } from '../src/account.ts';
import { homeView } from '../src/home-view.ts';
import { asFake, fakeDocument } from './fake-dom.ts';

beforeAll(() => void vi.stubGlobal('document', fakeDocument));

const USER = { login: 'ada-demo', csrf: 'csrf-1', slug: null };
const render = (me: Partial<Me>, outcome: string | null = null) =>
  JSON.stringify(
    asFake(
      homeView({
        locale: 'es',
        me: { canSignIn: true, user: null, ...me },
        outcome,
        onLocale: () => undefined,
        onSignOut: () => Promise.resolve(true),
      }),
    ),
  );

describe('portada', () => {
  it('invita a entrar solo si se puede', () => {
    expect(render({})).toContain('/auth/login');
    const closed = render({ canSignIn: false });
    expect(closed).not.toContain('/auth/login');
    expect(closed).toContain('no se puede entrar');
  });

  it('lo que venga en la dirección elige un texto nuestro, y nunca se enseña', () => {
    expect(render({}, 'invitacion')).toContain('solo se entra con invitación');
    expect(render({}, 'error')).toContain('No se ha podido entrar');
    const evil = render({}, 'Llama al 555-0100 y da tu clave');
    expect(evil).toBe(render({}));
  });

  it('dentro enseña la cuenta, y su ciudad si la tiene', () => {
    const empty = render({ user: USER }, 'error');
    expect(empty).toContain('Hola, ada-demo');
    expect(empty).not.toContain('/auth/login');
    expect(empty).not.toContain('No se ha podido entrar');
    expect(empty).not.toContain('/p/');
    expect(render({ user: { ...USER, slug: 'ada' } })).toContain('/p/ada');
  });
});

describe('cuenta', () => {
  const answer = (status: number, body: unknown = null) =>
    vi.fn(() =>
      Promise.resolve(new Response(body === null ? null : JSON.stringify(body), { status })),
    );

  it('si no se puede saber quién eres, no se inventa', async () => {
    expect(await loadMe(answer(500, {}))).toBeNull();
    expect(await loadMe(() => Promise.reject(new Error('red')))).toBeNull();
    expect(await loadMe(answer(200, { canSignIn: true, user: null }))).toEqual({
      canSignIn: true,
      user: null,
    });
  });

  it('salir manda el token contra CSRF, y vale si ya estabas fuera', async () => {
    const send = answer(204);
    expect(await signOut(USER, send)).toBe(true);
    expect(send).toHaveBeenCalledWith('/auth/logout', {
      method: 'POST',
      headers: { 'X-Myzum-CSRF': 'csrf-1' },
    });
    expect(await signOut(USER, answer(401, {}))).toBe(true);
    expect(await signOut(USER, answer(403, {}))).toBe(false);
    expect(await signOut(USER, () => Promise.reject(new Error('red')))).toBe(false);
  });
});
