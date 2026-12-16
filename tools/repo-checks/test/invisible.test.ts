import { describe, expect, it } from 'vitest';
import { findInvisible, isProbablyText } from '../src/invisible.ts';

// Los caracteres se construyen con fromCodePoint: este archivo tampoco puede tenerlos.
const ch = (cp: number) => String.fromCodePoint(cp);

describe('detección de Trojan Source', () => {
  it.each([0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069])(
    'detecta el control bidi U+%s',
    (cp) => {
      expect(findInvisible(`const ok = "a${ch(cp)}b";`)).toHaveLength(1);
    },
  );

  it.each([0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x2060, 0xfeff])(
    'detecta el invisible U+%s',
    (cp) => {
      expect(findInvisible(`x${ch(cp)}`)).toHaveLength(1);
    },
  );

  it('da línea, columna y punto de código', () => {
    expect(findInvisible(`uno\ndos ${ch(0x202e)}`)).toEqual([
      { line: 2, column: 5, codepoint: 'U+202E' },
    ]);
  });

  it('admite los escapes y el texto normal (acentos, emojis)', () => {
    expect(findInvisible('const rlo = "\\u202E"; // ñandú 😀 — «comillas»')).toEqual([]);
  });

  it('salta binarios', () => {
    expect(isProbablyText('a.glb', new Uint8Array([1]))).toBe(false);
    expect(isProbablyText('a.dat', new Uint8Array([65, 0, 66]))).toBe(false);
    expect(isProbablyText('a.ts', new Uint8Array([65, 66]))).toBe(true);
  });
});
