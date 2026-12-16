import { describe, expect, it } from 'vitest';
import {
  MAX_CONFIG_BYTES,
  MAX_ISSUES,
  MAX_PATH_SEGMENT,
  parseConfigInput,
  toIssues,
} from '../src/page/config-input.ts';
import { validConfig } from './fixtures.ts';

const json = (v: unknown) => JSON.stringify(v);

describe('entrada de config', () => {
  it('acepta una config válida y aplica valores por defecto', () => {
    const r = parseConfigInput(json(validConfig()));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.config.visitors.reception.enabledIn.sim).toBe(false);
  });

  it('mide el tope en bytes UTF-8, no en caracteres', () => {
    // 66 000 emojis: 132 000 unidades UTF-16 (bajo el tope) pero 264 000 bytes (sobre él).
    const raw = json({ ...validConfig(), pad: '😀'.repeat(66_000) });
    expect(raw.length).toBeLessThan(MAX_CONFIG_BYTES);
    expect(parseConfigInput(raw)).toEqual({ ok: false, error: 'too_large' });
  });

  it.each([
    ['JSON roto', '{"version":1,', 'invalid_json'],
    ['no es texto', 42, 'invalid'],
    ['sin versión', json({ page: {} }), 'invalid'],
    ['versión no entera', json({ ...validConfig(), version: 1.5 }), 'invalid'],
    ['versión futura', json({ ...validConfig(), version: 2 }), 'unsupported_version'],
  ])('%s', (_c, raw, error) => {
    expect(parseConfigInput(raw)).toMatchObject({ ok: false, error });
  });

  it('rechaza claves desconocidas (esquema estricto)', () => {
    const r = parseConfigInput(json({ ...validConfig(), extra: true }));
    expect(r).toMatchObject({ ok: false, error: 'invalid' });
  });
});

describe('prototype pollution', () => {
  it.each([
    '{"__proto__":{"polluted":true},"version":1}',
    '{"version":1,"page":{"__proto__":{"polluted":true}}}',
    '{"version":1,"constructor":{"prototype":{"polluted":true}}}',
    '{"version":1,"projects":[{"prototype":{"polluted":true}}]}',
  ])('rechaza %s sin contaminar nada', (raw) => {
    expect(parseConfigInput(raw)).toEqual({ ok: false, error: 'forbidden_key' });
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(Object.prototype).not.toHaveProperty('polluted');
  });
});

describe('issues: sin valores ni claves completas del cliente', () => {
  it('como mucho 20, con cada segmento de ruta truncado a 64', () => {
    const longKey = 'k'.repeat(200);
    const issues = toIssues(
      Array.from({ length: 50 }, (_, i) => ({
        path: ['projects', i, longKey],
        code: 'invalid_type',
      })),
    );
    expect(issues).toHaveLength(MAX_ISSUES);
    for (const issue of issues) {
      for (const seg of issue.path.split('.'))
        expect(seg.length).toBeLessThanOrEqual(MAX_PATH_SEGMENT);
    }
  });

  it('canario: ni valores ni el final de claves largas llegan a la respuesta', () => {
    const value = 'CANARY_VALUE_9f2c';
    const key = `${'x'.repeat(MAX_PATH_SEGMENT)}CANARY_KEY_TAIL`;
    const cfg = validConfig() as Record<string, unknown> & { page: Record<string, unknown> };
    cfg.page['displayName'] = `${value}\u202E`; // valor inválido (bidi)
    cfg.page[key] = value; // clave desconocida
    cfg[key] = { [key]: value };
    const out = JSON.stringify(parseConfigInput(json(cfg)));
    expect(out).toContain('"error":"invalid"');
    expect(out).not.toContain(value);
    expect(out).not.toContain('CANARY_KEY_TAIL');
    // Ruta sintética con la clave del cliente: queda truncada.
    expect(JSON.stringify(toIssues([{ path: [key, key], code: 'x' }]))).not.toContain(
      'CANARY_KEY_TAIL',
    );
  });
});
