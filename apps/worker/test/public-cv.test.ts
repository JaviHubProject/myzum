import type { PageConfig } from '@myzum/shared';
import { pageConfig } from '@myzum/shared';
import { expect, it } from 'vitest';
import { projectPublicPage } from '../src/page/public-page.ts';
import { validConfig } from './fixtures.ts';

it('un campo del CV que nadie ha puesto en la lista blanca no sale, aunque esté guardado', () => {
  const config: PageConfig = pageConfig.parse(validConfig());
  const secret = { note: 'CANARY_CV_7f3e' };
  // Como si mañana la config ganase un campo privado: la proyección no puede arrastrarlo.
  config.page.cv = {
    headline: { es: 'Desarrollo seguro', ...secret },
    experience: [{ role: { es: 'Dev' }, place: 'Ficticia', from: '2022', ...secret }],
    education: [{ title: { es: 'Curso' }, place: 'Ficticia', ...secret }],
    ...secret,
  };
  const page = projectPublicPage(config);
  expect(page?.page.cv).toEqual({
    headline: { es: 'Desarrollo seguro' },
    experience: [{ role: { es: 'Dev' }, place: 'Ficticia', from: '2022' }],
    education: [{ title: { es: 'Curso' }, place: 'Ficticia' }],
  });
});
