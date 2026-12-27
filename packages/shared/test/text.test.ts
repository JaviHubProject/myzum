import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { firstLine, FORBIDDEN_CHARS, repoSignal } from '../src/index.ts';

describe('firstLine', () => {
  it('se queda con la primera línea, sin lo que engaña a la vista', () => {
    expect(firstLine('  fix: algo\n\nCo-authored-by: x', 200)).toBe('fix: algo');
    expect(firstLine('a\u202Eb\u200Bc\u0007', 200)).toBe('abc');
    expect(firstLine('\u200B', 200)).toBe('');
  });

  it('nunca pasa del máximo ni parte un emoji, venga lo que venga', () => {
    expect(firstLine('ab😀', 3)).toBe('ab');
    fc.assert(
      fc.property(
        fc.string({ unit: 'binary', maxLength: 600 }),
        fc.integer({ min: 1, max: 60 }),
        (raw, max) => {
          const out = firstLine(raw, max);
          expect(out.length).toBeLessThanOrEqual(max);
          expect(FORBIDDEN_CHARS.test(out)).toBe(false);
          expect(/[\n\r]/.test(out)).toBe(false);
        },
      ),
    );
  });
});

it('la clave de un evento no admite cualquier cosa', () => {
  const s = { kind: 'ci.run', status: 'success', occurredAt: 1 };
  expect(repoSignal.safeParse({ ...s, key: 'run-1234-1-success' }).success).toBe(true);
  for (const key of ['run-1', 'run-[object Object]-1', `run-${'1'.repeat(40)}`]) {
    expect(repoSignal.safeParse({ ...s, key }).success, key).toBe(false);
  }
});
