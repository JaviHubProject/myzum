import { describe, expect, it } from 'vitest';
import { assertLocalUrl, loadConfig, parseDevVars } from '../src/seed.ts';

const VALID = `
version: 1
page:
  slug: ada-demo
  displayName: Ada Demo
  ownerLogin: ada-demo
  title: { es: Proyectos de Ada }
visitors: { defaultMode: safe }
projects:
  - id: tienda
    name: Tienda Ficticia
    summary: { es: Una tienda de ejemplo. }
    order: 0
    preset: web-app
`;

describe('loadConfig', () => {
  it('valida y prepara el JSON original', () => {
    const r = loadConfig(VALID);
    expect(r).toMatchObject({ ok: true, slug: 'ada-demo', ownerLogin: 'ada-demo' });
    if (r.ok) expect(JSON.parse(r.json)).not.toHaveProperty('page.theme'); // sin valores por defecto
  });

  it('una config inválida no se prepara para enviar', () => {
    const r = loadConfig(VALID.replace('preset: web-app', 'preset: nave-espacial'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.join()).toContain('projects.0.preset');
  });

  it('YAML roto o con bomba de alias', () => {
    expect(loadConfig('a: [1, 2').ok).toBe(false);
    const bomb = ['a: &a [x, x, x, x, x, x, x, x, x]']
      .concat(
        Array.from(
          { length: 8 },
          (_, i) =>
            `${'bcdefghi'[i]}: &${'bcdefghi'[i]} [${Array(9)
              .fill(i ? `*${'bcdefghi'[i - 1]}` : '*a')
              .join(', ')}]`,
        ),
      )
      .join('\n');
    expect(loadConfig(bomb).ok).toBe(false);
  });
});

describe('parseDevVars', () => {
  it('lee claves, quita comillas e ignora comentarios', () => {
    expect(parseDevVars('# c\nDEV_SEED_TOKEN="abc"\n  OTRA = x \n#X=1\n')).toEqual({
      DEV_SEED_TOKEN: 'abc',
      OTRA: 'x',
    });
  });
});

describe('assertLocalUrl', () => {
  it.each(['http://localhost:8787', 'http://127.0.0.1:9000'])('admite %s', (u) => {
    expect(() => assertLocalUrl(u)).not.toThrow();
  });
  it.each([
    'https://myzum.example',
    'http://localhost.evil.test',
    'http://10.0.0.1',
    'https://localhost',
  ])('rechaza %s (el token nunca sale de la máquina)', (u) => {
    expect(() => assertLocalUrl(u)).toThrow();
  });
});
