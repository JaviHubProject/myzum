import { pageId } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { newPageId, newRandomId } from '../src/ids.ts';

describe('ids aleatorios de 128 bits', () => {
  it('tienen 32 caracteres hex y los acepta el esquema', () => {
    const id = newPageId();
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(pageId.safeParse(id).success).toBe(true);
  });

  it('no se repiten y no tienen prefijo temporal (a diferencia de un ULID)', () => {
    const ids = Array.from({ length: 10_000 }, newRandomId);
    expect(new Set(ids).size).toBe(ids.length);
    // Un ULID creado en el mismo milisegundo comparte los 10 primeros caracteres.
    const prefixes = new Set(ids.map((id) => id.slice(0, 6)));
    expect(prefixes.size).toBeGreaterThan(9_000);
  });

  it('el esquema rechaza ULIDs, mayúsculas y longitudes distintas', () => {
    for (const bad of [
      '01JFAKEULID000000000000000',
      'A'.repeat(32),
      'a'.repeat(31),
      'a'.repeat(33),
    ]) {
      expect(pageId.safeParse(bad).success, bad).toBe(false);
    }
  });
});
