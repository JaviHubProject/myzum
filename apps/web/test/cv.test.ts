import type { PublicPage } from '@myzum/shared';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { cvDialog, cvDownload, cvSection, dateText, holoPages } from '../src/cv.ts';
import { cvImage, cvUrl } from '../src/dom.ts';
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
    if (!work || !('lines' in work)) throw new Error('falta la experiencia');
    expect(who).toEqual({ title: 'Ada Demo', lines: ['Secure development', 'Software pequeño'] });
    expect(work.lines[0]).toBe('Desarrolladora · Ficticia · Oct 2022 – today');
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

  it('con PDF, el proyector y la ficha enseñan el PDF, y se puede descargar', () => {
    const own = { ...page(CV), cvFile: { pages: 2 } };
    expect(holoPages(own, 'es')).toEqual([{ image: '/cv/ada/1.png' }, { image: '/cv/ada/2.png' }]);
    const box = asFake(cvDialog(own, 'es')!.dialog);
    expect(box.all((e) => e.tag === 'img').map((e) => e.attrs['src'])).toEqual([
      '/cv/ada/1.png',
      '/cv/ada/2.png',
    ]);
    expect(box.all((e) => e.tag === 'a').map((e) => e.attrs['href'])).toEqual(['/cv/ada/cv.pdf']);
    // En modo texto, lo escrito y el enlace.
    expect(asFake(cvDownload(own, 'es')!).attrs['href']).toBe('/cv/ada/cv.pdf');
    expect(cvDownload(page(CV), 'es')).toBeNull();
  });

  it('las direcciones del CV solo salen de un slug y un número válidos', () => {
    for (const slug of ['', '..', '//evil.test', 'ada/../x', 'ADA', 'a b c']) {
      expect(() => cvUrl(slug), slug).toThrow();
      expect(() => cvImage(slug, 1, ''), slug).toThrow();
    }
    for (const n of [0, -1, 1.5, NaN]) expect(() => cvUrl('ada', n)).toThrow();
  });

  it('las fechas no se mueven de mes por la zona horaria', () => {
    expect(dateText('2022-01', 'es')).toBe('ene 2022');
    expect(dateText('2022-12', 'en')).toBe('Dec 2022');
    expect(dateText('2022', 'es')).toBe('2022');
  });
});
