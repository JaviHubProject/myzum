import { describe, expect, it } from 'vitest';
import { cv } from '../src/index.ts';

const job = { role: { es: 'Desarrolladora' }, place: 'Empresa Ficticia', from: '2022-10' };

describe('CV (ADR 0031)', () => {
  it('vale vacío, a medias o entero', () => {
    expect(cv.safeParse({}).success).toBe(true);
    expect(cv.safeParse({ experience: [job], skills: ['Docker'] }).success).toBe(true);
  });

  it.each(['email', 'phone', 'address', 'birth', 'photo', 'telefono', 'dni'])(
    'no hay dónde poner %s',
    (key) => {
      expect(cv.safeParse({ [key]: 'x' }).success).toBe(false);
      expect(cv.safeParse({ experience: [{ ...job, [key]: 'x' }] }).success).toBe(false);
    },
  );

  it('las fechas son un año, o un año y un mes', () => {
    const at = (from: string) => cv.safeParse({ experience: [{ ...job, from }] }).success;
    for (const ok of ['2022', '2022-01', '1999-12']) expect(at(ok), ok).toBe(true);
    for (const bad of ['2022-10-05', '2022-13', '2022-00', '22', '1822', 'hoy', '']) {
      expect(at(bad), bad).toBe(false);
    }
  });

  it('tiene topes, y no admite texto invisible ni bidireccional', () => {
    expect(cv.safeParse({ experience: Array(9).fill(job) }).success).toBe(false);
    expect(cv.safeParse({ skills: Array(25).fill('x') }).success).toBe(false);
    expect(cv.safeParse({ headline: { es: 'a\u202Eb' } }).success).toBe(false);
  });
});
