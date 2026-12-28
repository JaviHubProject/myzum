import { FURNITURE, MAX_ITEMS } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { ENTRIES, nameOf, search, toneOf } from '../src/edit/catalogue.ts';
import { MAX_ITEMS as MAX_HERE } from '../src/edit/furnish.ts';

describe('catálogo de muebles (ADR 0047)', () => {
  it('están todos, cada uno en una sola categoría y con nombre propio', () => {
    expect(ENTRIES.map((e) => e.kind).sort()).toEqual([...FURNITURE].sort());
    for (const locale of ['es', 'en'] as const) {
      const names = FURNITURE.map((kind) => nameOf(kind, locale));
      expect(new Set(names).size, locale).toBe(FURNITURE.length);
    }
    for (const kind of FURNITURE) expect(['work', 'rest', 'decor']).toContain(toneOf(kind));
    expect(MAX_HERE).toBe(MAX_ITEMS);
  });

  it('busca sin tildes ni mayúsculas, por categoría y en los dos idiomas', () => {
    const kinds = (text: string) => search(text).map((e) => e.kind);
    expect(kinds('SOFA')).toContain('sofa-corner');
    expect(kinds('libelula')).toEqual(['dragonfly']);
    expect(kinds('robot arm')).toEqual(['arm']);
    expect(kinds('plantas bonsai')).toEqual(['bonsai']);
    expect(kinds('zzz')).toEqual([]);
    expect(kinds('  ')).toHaveLength(FURNITURE.length);
  });
});
