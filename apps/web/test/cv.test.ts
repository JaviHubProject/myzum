import type { PublicPage } from '@myzum/shared';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { cvDialog, cvSection, dateText, holoPages } from '../src/cv.ts';
import { asFake, fakeDocument } from './fake-dom.ts';

beforeAll(() => void vi.stubGlobal('document', fakeDocument));

type Page = PublicPage['page'];
const EVIL = '<img src=x onerror=alert(1)>';
const page = (cv?: Page['cv']): Page => ({
  slug: 'ada',
  displayName: 'Ada Demo',
  title: { es: 'Los proyectos de Ada' },
  tagline: { es: 'Software pequeño' },
  theme: { bgFrom: '#3b1a66', bgTo: '#0f0819', accent: '#ffd24a', font: 'outfit' },
  defaultMode: 'safe',
  ...(cv && { cv }),
});
const CV: Page['cv'] = {
  headline: { es: 'Desarrollo seguro', en: 'Secure development' },
  experience: [
    { role: { es: 'Desarrolladora' }, place: 'Ficticia', from: '2022-10' },
    { role: { es: 'Prácticas' }, place: EVIL, from: '2021', to: '2022' },
  ],
  education: [{ title: { es: 'Ingeniería' }, place: 'Uni Ficticia' }],
  skills: ['Docker', 'OAuth'],
};

describe('CV', () => {
  it('sin CV el proyector enseña quién es, y no hay ficha que abrir', () => {
    expect(holoPages(page(), 'es')).toEqual([{ title: 'Ada Demo', lines: ['Software pequeño'] }]);
    expect(cvSection(page(), 'es')).toBeNull();
    for (const empty of [undefined, {}, { skills: [] }]) {
      expect(cvDialog(page(empty), 'es')).toBeNull();
    }
  });

  it('con CV reparte lo importante entre las caras, en el idioma de quien mira', () => {
    const [who, work, know] = holoPages(page(CV), 'en');
    expect(who).toEqual({ title: 'Ada Demo', lines: ['Secure development', 'Software pequeño'] });
    expect(work?.lines[0]).toBe('Desarrolladora · Ficticia · Oct 2022 – today');
    expect(know).toEqual({
      title: 'Skills',
      lines: ['Docker · OAuth', 'Ingeniería · Uni Ficticia'],
    });
  });

  it('la ficha lo cuenta entero, y lo hostil se queda en texto', () => {
    const text = asFake(cvSection(page(CV), 'es')!).text;
    for (const part of [
      'Desarrollo seguro',
      'oct 2022 – hoy',
      '2021 – 2022',
      'Uni Ficticia',
      'OAuth',
    ]) {
      expect(text).toContain(part);
    }
    expect(text).toContain(EVIL);
    expect(asFake(cvSection(page(CV), 'es')!).all((e) => e.tag === 'img')).toEqual([]);
  });

  it('las fechas no se mueven de mes por la zona horaria', () => {
    expect(dateText('2022-01', 'es')).toBe('ene 2022');
    expect(dateText('2022-12', 'en')).toBe('Dec 2022');
    expect(dateText('2022', 'es')).toBe('2022');
  });
});
