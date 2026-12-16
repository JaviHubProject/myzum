import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import {
  createAccount,
  createPage,
  InvalidInputError,
  pageIdBySlug,
  SlugUnavailableError,
} from '../src/db/index.ts';

const NOW = Date.UTC(2026, 11, 16);
let nextGithubId = 1000;
const account = () =>
  createAccount(env.DB, { githubUserId: nextGithubId++, githubLogin: 'ada-demo' }, NOW);

describe('índice global en D1', () => {
  it('crea una página y resuelve su slug al mismo pageId', async () => {
    const acc = await account();
    const id = await createPage(env.DB, acc, 'ada-demo', NOW);
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(await pageIdBySlug(env.DB, 'ada-demo')).toBe(id);
  });

  it('un slug no puede repetirse', async () => {
    await createPage(env.DB, await account(), 'repetido', NOW);
    await expect(createPage(env.DB, await account(), 'repetido', NOW)).rejects.toThrow(
      SlugUnavailableError,
    );
  });

  it('una cuenta solo tiene una página en el MVP', async () => {
    const acc = await account();
    await createPage(env.DB, acc, 'primera', NOW);
    await expect(createPage(env.DB, acc, 'segunda', NOW)).rejects.toThrow();
  });

  it.each([
    'api',
    'admin',
    'myzum',
    'ws',
    'webhooks',
    'Ada-Demo',
    'a',
    'con--doble',
    '-x-',
    'ñu-ñu',
  ])('rechaza el slug %s con el mismo error que uno ocupado', async (slug) => {
    await expect(createPage(env.DB, await account(), slug, NOW)).rejects.toThrow(
      SlugUnavailableError,
    );
  });

  it('un slug inválido o con intento de inyección no resuelve a nada', async () => {
    await createPage(env.DB, await account(), 'victima', NOW);
    for (const slug of ["x' OR '1'='1", 'victima; DROP TABLE pages', '%', 'VICTIMA', ' victima']) {
      expect(await pageIdBySlug(env.DB, slug), slug).toBeNull();
    }
    expect(await pageIdBySlug(env.DB, 'victima')).not.toBeNull();
  });

  it('la base de datos repite las comprobaciones aunque se salte la aplicación', async () => {
    const acc = await account();
    const insert = (id: string, slug: string) =>
      env.DB.prepare('INSERT INTO pages (id, account_id, slug, created_at) VALUES (?, ?, ?, ?)')
        .bind(id, acc, slug, NOW)
        .run();
    await expect(insert('a'.repeat(32), 'Mayus')).rejects.toThrow(/CHECK/);
    await expect(insert('a'.repeat(32), 'con--doble')).rejects.toThrow(/CHECK/);
    await expect(insert('01JFAKEULID000000000000000', 'valido-uno')).rejects.toThrow(/CHECK/);
    await expect(insert('a'.repeat(32), 'ab')).rejects.toThrow(/CHECK/);
  });

  it('valida la cuenta antes de escribir', async () => {
    await expect(
      createAccount(env.DB, { githubUserId: -1, githubLogin: 'ada' }, NOW),
    ).rejects.toThrow(InvalidInputError);
    await expect(
      createAccount(env.DB, { githubUserId: 5, githubLogin: 'no válido!' }, NOW),
    ).rejects.toThrow(InvalidInputError);
  });
});

describe('canario de privacidad del esquema', () => {
  /** Nombres de columna que nunca deben existir en claro (reglas 8 y 9). */
  const FORBIDDEN =
    /email|mail|ip_?addr|^ip$|user_?agent|^ua$|location|country|city|password|secret|token(?!_hash)/i;

  it('ninguna tabla guarda emails, IPs, user-agents, ubicación ni secretos en claro', async () => {
    const tables = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations'",
    ).all<{ name: string }>();
    const names = tables.results.map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(['accounts', 'pages']));
    for (const table of names) {
      const cols = await env.DB.prepare('SELECT name FROM pragma_table_info(?)')
        .bind(table)
        .all<{ name: string }>();
      for (const { name } of cols.results) {
        expect(FORBIDDEN.test(name), `${table}.${name}`).toBe(false);
      }
    }
  });

  it('la expresión del canario detecta lo que debe', () => {
    for (const bad of [
      'email',
      'owner_email',
      'ip',
      'ip_address',
      'user_agent',
      'session_token',
      'api_secret',
    ]) {
      expect(FORBIDDEN.test(bad), bad).toBe(true);
    }
    for (const ok of ['id', 'slug', 'github_login', 'token_hash', 'created_at']) {
      expect(FORBIDDEN.test(ok), ok).toBe(false);
    }
  });
});
