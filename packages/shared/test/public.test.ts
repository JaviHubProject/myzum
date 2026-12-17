import { describe, expect, it } from 'vitest';
import { pageConfig, publicPage } from '../src/index.ts';
import { demoConfig } from './fixtures.ts';

const withTheme = (font: unknown) => {
  const cfg = demoConfig() as { page: Record<string, unknown> };
  cfg.page['theme'] = { font };
  return cfg;
};

describe('tema: fuente de lista cerrada', () => {
  it.each(['https://evil.test/f.woff2', 'url(x)', 'Comic Sans MS', '', 'OUTFIT'])(
    'rechaza la fuente %j',
    (font) => {
      expect(pageConfig.safeParse(withTheme(font)).success).toBe(false);
    },
  );
  it('acepta las fuentes del enum', () => {
    expect(pageConfig.safeParse(withTheme('outfit')).success).toBe(true);
  });
});

describe('id de proyecto', () => {
  it('no puede ser solo dígitos (no puede coincidir con un repoId)', () => {
    const cfg = demoConfig() as { projects: Record<string, unknown>[] };
    cfg.projects[0]!['id'] = '123456789';
    expect(pageConfig.safeParse(cfg).success).toBe(false);
    cfg.projects[0]!['id'] = 'tienda-2';
    expect(pageConfig.safeParse(cfg).success).toBe(true);
  });
});

describe('esquema público', () => {
  const base = {
    mode: 'safe',
    page: {
      slug: 'ada-demo',
      displayName: 'Ada',
      title: { es: 'Hola' },
      theme: { bgFrom: '#000000', bgTo: '#111111', accent: '#222222', font: 'outfit' },
      defaultMode: 'safe',
    },
    projects: [],
  };

  it('acepta la forma mínima', () => {
    expect(publicPage.safeParse(base).success).toBe(true);
  });

  it('el modo de la visita es obligatorio y solo admite los tres modos', () => {
    const sinModo: Partial<typeof base> = { ...base };
    delete sinModo.mode;
    expect(publicPage.safeParse(sinModo).success).toBe(false);
    for (const mode of ['admin', 'FULL', '', null]) {
      expect(publicPage.safeParse({ ...base, mode }).success).toBe(false);
    }
  });

  it.each([
    ['pageId en la raíz', { ...base, pageId: 'a'.repeat(32) }],
    ['ownerLogin en page', { ...base, page: { ...base.page, ownerLogin: 'ada' } }],
    [
      'sources en un proyecto',
      {
        ...base,
        projects: [
          {
            id: 'x',
            name: 'X',
            summary: { es: 'x' },
            preset: 'web-app',
            sources: [{ connector: 'manual' }],
          },
        ],
      },
    ],
  ])('rechaza campos fuera de la lista blanca: %s', (_c, value) => {
    expect(publicPage.safeParse(value).success).toBe(false);
  });
});
