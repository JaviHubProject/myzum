import { describe, expect, it } from 'vitest';
import {
  ConfigVersionError,
  DEFAULT_THEME,
  LIMITS,
  migrateConfig,
  pageConfig,
  parsePageConfig,
} from '../src/index.ts';
import { demoConfig } from './fixtures.ts';

const errorsOf = (raw: unknown) => {
  const r = pageConfig.safeParse(raw);
  return r.success ? [] : r.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
};

describe('PageConfig v1', () => {
  it('acepta la configuración de ejemplo y aplica los valores por defecto', () => {
    const r = parsePageConfig(demoConfig());
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.page.theme).toEqual(DEFAULT_THEME);
    expect(r.data.visitors.reception.enabledIn).toEqual({ full: true, safe: true, sim: false });
    const gh = r.data.projects[0]!.sources[0]!;
    // Privacidad por defecto: el modo completo no enseña nada sensible si no se activa.
    expect(gh.connector === 'github' && gh.display).toEqual({
      commitMessages: false,
      branches: false,
      authors: false,
      securityDetails: false,
    });
    expect(gh.connector === 'github' && gh.privateOptIn).toBe(false);
  });

  it('rechaza claves desconocidas en cualquier nivel (esquemas estrictos)', () => {
    const cfg = demoConfig() as Record<string, unknown>;
    expect(errorsOf({ ...cfg, extra: 1 })).not.toEqual([]);
    const nested = demoConfig();
    (nested.projects[0] as Record<string, unknown>)['script'] = 'x';
    expect(errorsOf(nested)).not.toEqual([]);
  });

  it.each([
    ['carácter bidi (Trojan Source)', 'Ada\u202EnimdA'],
    ['carácter de anchura cero', 'Ada\u200BDemo'],
    ['control', 'Ada\u0007'],
    ['vacío tras recortar', '   '],
    ['demasiado largo', 'x'.repeat(61)],
  ])('rechaza nombres con %s', (_c, displayName) => {
    const cfg = demoConfig();
    cfg.page.displayName = displayName;
    expect(errorsOf(cfg)).not.toEqual([]);
  });

  it('normaliza a NFKC y recorta', () => {
    const cfg = demoConfig();
    cfg.page.displayName = '  Ａｄａ  '; // anchura completa
    const r = pageConfig.parse(cfg);
    expect(r.page.displayName).toBe('Ada');
  });

  it.each(['api', 'admin', 'ws', 'a', 'Mayus', 'con--doble', '-guion', 'x'.repeat(33)])(
    'rechaza el slug %s',
    (slug) => {
      const cfg = demoConfig();
      cfg.page.slug = slug;
      expect(errorsOf(cfg)).not.toEqual([]);
    },
  );

  it('rechaza ids de proyecto repetidos y agentes en salas inexistentes', () => {
    const dup = demoConfig();
    dup.projects[1]!.id = 'tienda';
    expect(errorsOf(dup).join()).toMatch(/repetidos/);
    const bad = demoConfig();
    bad.projects[1]!.agents![0]!.room = 'no-existe';
    expect(errorsOf(bad).join()).toMatch(/sala inexistente/);
  });

  it(`admite hasta ${LIMITS.projects} proyectos y ni uno más`, () => {
    const make = (n: number) => {
      const cfg = demoConfig();
      cfg.projects = Array.from({ length: n }, (_, i) => ({
        ...cfg.projects[0]!,
        id: `p${i}`,
        order: i,
      }));
      return cfg;
    };
    expect(errorsOf(make(LIMITS.projects))).toEqual([]);
    expect(errorsOf(make(LIMITS.projects + 1))).not.toEqual([]);
  });

  it('solo admite colores #rrggbb (nada de CSS arbitrario)', () => {
    const cfg = demoConfig() as ReturnType<typeof demoConfig> & {
      page: { theme?: Record<string, string> };
    };
    cfg.page.theme = { accent: 'red; background:url(x)' };
    expect(errorsOf(cfg)).not.toEqual([]);
  });
});

describe('migraciones', () => {
  const v1 = demoConfig();

  it('deja intacta una configuración ya actual', () => {
    expect(migrateConfig(v1)).toBe(v1);
  });

  it('aplica la cadena de migraciones en orden', () => {
    const migrations = {
      1: (raw: Record<string, unknown>) => ({ ...raw, version: 2, a: 1 }),
      2: (raw: Record<string, unknown>) => ({ ...raw, version: 3, b: 2 }),
    };
    expect(migrateConfig({ version: 1 }, migrations, 3)).toEqual({ version: 3, a: 1, b: 2 });
  });

  it.each([
    ['sin versión', {}],
    ['versión no entera', { version: 1.5 }],
    ['versión futura', { version: 99 }],
    ['no es un objeto', [1, 2]],
  ])('rechaza: %s', (_c, raw) => {
    expect(() => migrateConfig(raw)).toThrow(ConfigVersionError);
  });

  it('detecta migraciones que faltan o que no suben la versión', () => {
    expect(() => migrateConfig({ version: 1 }, {}, 2)).toThrow(/falta la migración/);
    expect(() => migrateConfig({ version: 1 }, { 1: (r) => r }, 2)).toThrow(/no dejó/);
  });
});
