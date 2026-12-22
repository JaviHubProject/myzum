import { describe, expect, it } from 'vitest';
import { contactsIn, cv } from '../src/index.ts';

const job = { role: { es: 'Desarrolladora' }, place: 'Empresa Ficticia', from: '2022-10' };

describe('CV (ADR 0031)', () => {
  it('vale vacío, a medias o entero', () => {
    expect(cv.safeParse({}).success).toBe(true);
    expect(cv.safeParse({ experience: [job], skills: ['Docker'] }).success).toBe(true);
  });

  it.each(['email', 'phone', 'address', 'birth', 'photo', 'telefono', 'dni'])(
    'no hay un campo para %s',
    (key) => {
      expect(cv.safeParse({ [key]: 'x' }).success).toBe(false);
      expect(cv.safeParse({ experience: [{ ...job, [key]: 'x' }] }).success).toBe(false);
    },
  );

  it('avisa si dentro de un texto parece haber un correo o un teléfono', () => {
    expect(
      contactsIn({
        about: { es: 'Escríbeme a ada@example.com', en: 'Hi' },
        experience: [{ ...job, text: { es: 'Llama al +34 600 123 456' } }],
        skills: ['600-12-34-56'],
      }),
    ).toEqual(['cv.about.es', 'cv.experience.0.text.es', 'cv.skills.0']);
    expect(contactsIn('ada@correo.sub.example.com')).toEqual(['cv']);
    expect(contactsIn('(600) 123 456')).toEqual(['cv']);
    const fine = {
      about: { es: 'Del 2019 al 2022 migré 1.500.000 filas, a 99,9 % @ 3 regiones' },
      experience: [job],
      skills: ['ISO 27001', 'OAuth 2.0', '@types/node'],
    };
    expect(contactsIn(fine)).toEqual([]);
  });

  it('las fechas son un año, o un año y un mes', () => {
    const at = (from: string) => cv.safeParse({ experience: [{ ...job, from }] }).success;
    for (const ok of ['2022', '2022-01', '1999-12']) expect(at(ok), ok).toBe(true);
    for (const bad of ['2022-10-05', '2022-13', '2022-00', '22', '1822', 'hoy', '']) {
      expect(at(bad), bad).toBe(false);
    }
  });

  it('tiene topes, y no admite texto invisible ni bidireccional', () => {
    expect(cv.safeParse({ experience: Array(9).fill(job) }).success).toBe(false);
    expect(cv.safeParse({ skills: Array(41).fill('x') }).success).toBe(false);
    expect(cv.safeParse({ headline: { es: 'a\u202Eb' } }).success).toBe(false);
  });
});
