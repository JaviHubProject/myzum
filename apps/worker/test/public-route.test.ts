import { runInDurableObject } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { publicPage } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.ts';
import type { Env } from '../src/app.ts';
import { createAccount, createPage } from '../src/db/index.ts';
import { pageStub } from '../src/page/page-stub.ts';

const NOW = Date.UTC(2026, 11, 16);
let githubId = 9000;
let n = 0;

const CANARIES = [
  'canary-owner-7f3e', // ownerLogin
  'CANARY_WORKFLOW_7f3e', // releaseWorkflow
  '987654321', // repoId
  'canary-hidden-7f3e', // id de proyecto oculto
  'CANARY_HIDDEN_NAME',
  'CANARY_HIDDEN_SUMMARY',
  'canary-hidden-link',
  'CANARY_HIDDEN_STACK',
  '#c0ffe1', // color de la torre de un proyecto oculto
  'canary-private-7f3e', // id de proyecto de un repo privado sin permiso
  'CANARY_PRIVATE_NAME',
  'CANARY_PRIVATE_SUMMARY',
];
const FORBIDDEN_KEYS = [
  'pageId',
  'accountId',
  'ownerLogin',
  'sources',
  'repoId',
  'visibility',
  'order',
  'version',
  'revision',
  'schemaVersion',
  'reception',
  'visitors',
];

/** CV con todos sus campos: sale entero, y nada más. */
const CV = {
  headline: { es: 'Desarrollo seguro', en: 'Secure development' },
  about: { es: 'Hago software pequeño.' },
  experience: [
    {
      role: { es: 'Desarrolladora' },
      place: 'Empresa Ficticia',
      from: '2022-10',
      to: '2025',
      text: { es: 'Integración continua.' },
    },
    { role: { es: 'Prácticas' }, place: 'Otra Ficticia', from: '2021' },
  ],
  education: [
    { title: { es: 'Ingeniería' }, place: 'Universidad Ficticia', year: '2021' },
    { title: { es: 'Curso' }, place: 'Academia Ficticia' },
  ],
  skills: ['TypeScript', 'Docker'],
};

/** Config con datos ficticios y canarios en todo lo que NO debe salir. */
const canaryConfig = (slug: string) => ({
  version: 1,
  page: {
    slug,
    displayName: 'Ada Demo',
    ownerLogin: 'canary-owner-7f3e',
    title: { es: 'Proyectos de Ada', en: "Ada's projects" },
    tagline: { es: 'Hola' },
    links: [{ kind: 'linkedin', url: 'https://www.linkedin.com/in/ada' }],
    cv: CV,
    theme: { accent: '#00ff88', time: 'dusk' },
  },
  visitors: { defaultMode: 'full', reception: { enabledIn: { sim: true }, showNames: true } },
  projects: [
    {
      id: 'segundo',
      name: 'Segundo',
      summary: { es: 'Va segundo.' },
      order: 5,
      preset: 'api',
      sources: [{ connector: 'manual' }],
    },
    {
      id: 'canary-hidden-7f3e',
      name: 'CANARY_HIDDEN_NAME',
      summary: { es: 'CANARY_HIDDEN_SUMMARY' },
      links: [{ kind: 'code', url: 'https://github.com/ada/canary-hidden-link' }],
      stack: ['CANARY_HIDDEN_STACK'],
      tower: { color: '#c0ffe1' },
      order: 0,
      visibility: 'hidden',
      preset: 'web-app',
    },
    {
      // De un repo privado y sin permiso explícito: no sale aunque `visibility` sea "public".
      id: 'canary-private-7f3e',
      name: 'CANARY_PRIVATE_NAME',
      summary: { es: 'CANARY_PRIVATE_SUMMARY' },
      order: 2,
      preset: 'web-app',
      sources: [{ connector: 'github', repoId: 987654322, repoVisibility: 'private' }],
    },
    {
      id: 'tienda',
      name: 'Tienda Ficticia',
      summary: { es: 'Va primero.', en: 'Goes first.' },
      links: [{ kind: 'site', url: 'https://tienda.example' }],
      stack: ['TypeScript', 'D1'],
      tower: {
        shape: 'sail',
        color: '#336699',
        trim: '#ffffff',
        facade: 'fins',
        height: 'tall',
        extras: ['garden', 'sign'],
      },
      order: 1,
      preset: 'web-app',
      rooms: [
        {
          id: 'front',
          kind: 'frontend',
          name: { es: 'Front' },
          items: [{ kind: 'desk', x: 1, z: 2, rot: 3 }],
        },
      ],
      agents: [{ id: 'ana', role: 'frontend', name: 'Ana', room: 'front', look: 'robot' }],
      sources: [
        {
          connector: 'github',
          repoId: 987654321,
          repoVisibility: 'private',
          privateOptIn: true,
          releaseWorkflow: 'CANARY_WORKFLOW_7f3e',
          display: { commitMessages: true, branches: true, authors: true, securityDetails: true },
        },
      ],
    },
  ],
});

async function newPage(withConfig: unknown = 'canary') {
  const slug = `publica-${n++}`;
  const accountId = await createAccount(
    env.DB,
    { githubUserId: githubId++, githubLogin: 'ada' },
    NOW,
  );
  const pageId = await createPage(env.DB, accountId, slug, NOW);
  if (withConfig === 'canary') {
    const r = await pageStub(env, pageId).putConfig(JSON.stringify(canaryConfig(slug)));
    expect(r.ok).toBe(true);
  }
  return { slug, pageId, accountId };
}

const get = (path: string, e: Env = env) => createApp().request(`https://myzum.test${path}`, {}, e);

/** D1 que registra cada sentencia y prohíbe batch/exec/dump. */
function spyDb(seen: string[]): D1Database {
  return new Proxy(env.DB, {
    get(target, key) {
      if (key === 'prepare') {
        return (sql: string) => {
          seen.push(sql);
          // eslint-disable-next-line no-restricted-syntax -- espía de test: reenvía la sentencia de la app
          return target.prepare(sql);
        };
      }
      if (key === 'batch' || key === 'exec' || key === 'dump') {
        throw new Error(`D1.${String(key)} en una visita`);
      }
      const v: unknown = Reflect.get(target, key);
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(target) : v;
    },
  });
}

const doState = (pageId: Parameters<typeof pageStub>[1]) =>
  runInDurableObject(pageStub(env, pageId), (_i, state) => {
    const sql = state.storage.sql;
    const tables = sql
      .exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
      .toArray()
      .map((r) => r.name)
      .filter((t) => t === 'config');
    const row = tables.length
      ? sql.exec('SELECT revision, updated_at, json FROM config WHERE id = 1').toArray()
      : [];
    return { size: sql.databaseSize, tables, row };
  });

describe('GET /api/p/:slug', () => {
  it('devuelve exactamente la lista blanca, con proyectos públicos ordenados', async () => {
    const { slug } = await newPage();
    const res = await get(`/api/p/${slug}`);
    expect(res.status).toBe(200);
    const body: unknown = await res.json();
    expect(publicPage.strict().safeParse(body).success).toBe(true);
    expect(body).toEqual({
      mode: 'safe',
      live: true,
      page: {
        slug,
        displayName: 'Ada Demo',
        title: { es: 'Proyectos de Ada', en: "Ada's projects" },
        tagline: { es: 'Hola' },
        links: [{ kind: 'linkedin', url: 'https://www.linkedin.com/in/ada' }],
        cv: CV,
        theme: {
          bgFrom: '#3b1a66',
          bgTo: '#0f0819',
          accent: '#00ff88',
          font: 'outfit',
          time: 'dusk',
        },
        defaultMode: 'safe',
      },
      projects: [
        {
          id: 'tienda',
          name: 'Tienda Ficticia',
          summary: { es: 'Va primero.', en: 'Goes first.' },
          links: [{ kind: 'site', url: 'https://tienda.example' }],
          stack: ['TypeScript', 'D1'],
          tower: {
            shape: 'sail',
            color: '#336699',
            trim: '#ffffff',
            facade: 'fins',
            height: 'tall',
            extras: ['garden', 'sign'],
          },
          preset: 'web-app',
          rooms: [
            {
              id: 'front',
              kind: 'frontend',
              name: { es: 'Front' },
              items: [{ kind: 'desk', x: 1, z: 2, rot: 3 }],
            },
          ],
          agents: [{ id: 'ana', role: 'frontend', name: 'Ana', room: 'front', look: 'robot' }],
        },
        { id: 'segundo', name: 'Segundo', summary: { es: 'Va segundo.' }, preset: 'api' },
      ],
    });
  });

  it('canarios: ni campos sensibles, ni proyectos ocultos, ni pageId/accountId', async () => {
    const { slug, pageId, accountId } = await newPage();
    const text = await (await get(`/api/p/${slug}`)).text();
    for (const c of [...CANARIES, pageId, accountId]) expect(text).not.toContain(c);
    for (const k of FORBIDDEN_KEYS) expect(text).not.toContain(`"${k}"`);
  });

  it('caché solo privada y corta', async () => {
    const { slug } = await newPage();
    const res = await get(`/api/p/${slug}`);
    expect(res.headers.get('cache-control')).toBe('private, max-age=60');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
  });

  it('ningún parámetro del cliente cambia la respuesta (el modo lo decide el servidor)', async () => {
    const { slug } = await newPage();
    const plain = await (await get(`/api/p/${slug}`)).text();
    for (const q of ['?mode=full', '?mode=sim', '?k=abc&mode=full&debug=1']) {
      expect(await (await get(`/api/p/${slug}${q}`)).text()).toBe(plain);
    }
  });

  it('misma respuesta para inexistente, reservado, inválido, sin config, corrupto y ruta desconocida', async () => {
    const empty = await newPage(null);
    const corrupt = await newPage();
    await runInDurableObject(pageStub(env, corrupt.pageId), (_i, state) => {
      state.storage.sql.exec("UPDATE config SET json = '{roto' WHERE id = 1");
    });
    const paths = [
      '/api/p/no-existe-nunca',
      '/api/p/admin',
      '/api/p/api',
      '/api/p/Mayus',
      `/api/p/${'a'.repeat(200)}`,
      '/api/p/%00',
      `/api/p/${empty.slug}`,
      `/api/p/${corrupt.slug}`,
      '/api/p/',
      '/no-existe',
    ];
    const snapshot = async (p: string) => {
      const r = await get(p);
      return { status: r.status, body: await r.text(), headers: [...r.headers.entries()].sort() };
    };
    const reference = await snapshot(paths[0]!);
    expect(reference.status).toBe(404);
    expect(reference.body).toBe('{"error":"not_found"}');
    for (const p of paths.slice(1)) expect(await snapshot(p), p).toEqual(reference);
  });

  it('cero escrituras: D1 solo SELECT, y el DO no cambia en absoluto', async () => {
    const withCfg = await newPage();
    const empty = await newPage(null);
    const seen: string[] = [];
    const before = [await doState(withCfg.pageId), await doState(empty.pageId)];
    for (const slug of [withCfg.slug, empty.slug, 'no-existe-nunca', 'admin']) {
      for (let i = 0; i < 3; i++) await get(`/api/p/${slug}`, { ...env, DB: spyDb(seen) });
    }
    expect(seen.length).toBeGreaterThan(0);
    for (const sql of seen) expect(sql.trimStart().toUpperCase()).toMatch(/^SELECT\b/);
    expect([await doState(withCfg.pageId), await doState(empty.pageId)]).toEqual(before);
    // Una página sin config sigue sin tabla: la visita no creó el esquema.
    expect(before[1]!.tables).toEqual([]);
  });
});
