import { HTTPS_URL } from '@myzum/shared';
import type { PublicPage, PublicProject } from '@myzum/shared';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { loadPage, slugFromPath } from '../src/api.ts';
import { h, OUTSIDE, outside } from '../src/dom.ts';
import { officeOf } from '../src/office.ts';
import { noticeView, textView } from '../src/text-view.ts';
import { MIN_CONTRAST, palette, worstContrast } from '../src/theme.ts';
import { asFake, fakeDocument } from './fake-dom.ts';

beforeAll(() => void vi.stubGlobal('document', fakeDocument));

const THEME = { bgFrom: '#3b1a66', bgTo: '#0f0819', accent: '#ffd24a', font: 'outfit' } as const;
const project = (p: Partial<PublicProject> = {}): PublicProject => ({
  id: 'tienda',
  name: 'Tienda',
  summary: { es: 'Una tienda.' },
  preset: 'web-app',
  ...p,
});
const pageWith = (projects: PublicProject[], mode: PublicPage['mode'] = 'safe'): PublicPage => ({
  mode,
  page: {
    slug: 'ada-demo',
    displayName: 'Ada Demo',
    title: { es: 'Los proyectos de Ada', en: "Ada's projects" },
    theme: THEME,
    defaultMode: mode,
  },
  projects,
});
const render = (data: PublicPage, locale: 'es' | 'en' = 'es') => asFake(textView(data, locale));

describe('h()', () => {
  it('deja el texto hostil como texto', () => {
    const evil = '<img src=x onerror=alert(1)>';
    expect(asFake(h('p', {}, evil)).children).toEqual([evil]);
  });

  it.each(['onclick', 'style', 'srcdoc', 'src', 'formaction', 'ONCLICK', 'aria-x onclick'])(
    'rechaza el atributo %s',
    (name) => expect(() => h('a', { [name]: 'x' })).toThrow('atributo'),
  );

  it.each([
    // eslint-disable-next-line no-script-url -- es justo lo que tiene que rechazar
    'javascript:alert(1)',
    'https://evil.test',
    '//evil.test',
    '/\\evil.test',
    ' /x',
    '',
    '/\t/evil.test',
    '/\n/evil.test',
    '/x\r',
  ])('rechaza el enlace %j', (href) => expect(() => h('a', { href })).toThrow('enlace'));

  it.each(['script', 'SCRIPT', 'iframe', 'style', 'base'])('rechaza <%s>', (tag) => {
    expect(() => h(tag as 'p')).toThrow('etiqueta');
  });
});

describe('outside()', () => {
  it('exige exactamente lo mismo que el servidor', () => {
    expect(OUTSIDE.source).toBe(HTTPS_URL.source);
  });

  it('abre fuera sin contar de dónde se viene', () => {
    const a = asFake(outside('https://github.com/ada/x?y=1#z', 'Código'));
    expect(a.tag).toBe('a');
    expect(a.attrs).toEqual({
      href: 'https://github.com/ada/x?y=1#z',
      target: '_blank',
      rel: 'noopener noreferrer',
    });
  });

  it.each([
    // eslint-disable-next-line no-script-url -- es justo lo que tiene que rechazar
    'javascript:alert(1)',
    'http://a.example',
    '//a.example',
    'https://a@b.example',
    'https://a.example/"x',
    'https://a.example/\tb',
    '/dentro',
  ])('aunque el servidor fallase, %j se queda en texto', (url) => {
    const el = asFake(outside(url, 'Código'));
    expect([el.tag, el.attrs, el.text]).toEqual(['span', {}, 'Código']);
  });
});

describe('slugFromPath', () => {
  it('solo acepta /p/<slug>', () => {
    expect(slugFromPath('/p/ada-demo')).toBe('ada-demo');
    for (const bad of ['/', '/p/', '/p/a', '/p/ada/x', '/p/..%2Fapi', '/p/Ada', '/x/ada-demo']) {
      expect(slugFromPath(bad), bad).toBeNull();
    }
  });
});

describe('loadPage', () => {
  const answer = (status: number, body = '{}') =>
    vi.fn<typeof fetch>(async () => new Response(body, { status }));

  it('pide solo su página y distingue "no existe" de "ha fallado"', async () => {
    const get = answer(200, JSON.stringify(pageWith([])));
    expect(await loadPage('ada-demo', get)).toEqual({ ok: true, page: pageWith([]) });
    expect(get.mock.calls.map((c) => c[0])).toEqual(['/api/p/ada-demo']);
    expect(await loadPage('x', answer(404))).toEqual({ ok: false, reason: 'missing' });
    for (const status of [421, 429, 500]) {
      expect(await loadPage('x', answer(status))).toEqual({ ok: false, reason: 'error' });
    }
  });

  it('sin red o con una respuesta que no es JSON, error', async () => {
    const offline = vi.fn<typeof fetch>(() => Promise.reject(new TypeError('red')));
    expect(await loadPage('x', offline)).toEqual({ ok: false, reason: 'error' });
    expect(await loadPage('x', answer(200, '<html>'))).toEqual({ ok: false, reason: 'error' });
  });
});

describe('officeOf', () => {
  it('sin personalizar, las salas y los agentes del preset', () => {
    const rooms = officeOf(project());
    expect(rooms).toHaveLength(8);
    expect(rooms.find((r) => r.kind === 'cicd')?.agents).toEqual([
      { id: 'kai', name: 'Kai', role: 'devops' },
    ]);
  });

  it('con salas propias, cada agente del preset va a la de su tipo o no sale', () => {
    const rooms = officeOf(
      project({ rooms: [{ id: 'mia', kind: 'cicd', name: { es: 'La fábrica' } }] }),
    );
    expect(rooms.map((r) => [r.id, r.agents.map((a) => a.name)])).toEqual([['mia', ['Kai']]]);
  });

  it('con agentes propios, solo ellos', () => {
    const rooms = officeOf(
      project({ agents: [{ id: 'lin', role: 'data', name: 'Lin', room: 'db' }] }),
    );
    expect(rooms.flatMap((r) => r.agents.map((a) => `${r.id}:${a.name}`))).toEqual(['db:Lin']);
  });

  it('un preset sin construir no se inventa salas', () => {
    expect(officeOf(project({ preset: 'homelab' }))).toEqual([]);
  });
});

describe('modo texto', () => {
  it('cuenta todo: título, modo, proyectos, salas y agentes', () => {
    const el = render(pageWith([project(), project({ id: 'notas', name: 'Notas' })]));
    for (const s of ['Los proyectos de Ada', 'Ada Demo', 'Tienda', 'Notas']) {
      expect(el.text, s).toContain(s);
    }
    expect(el.text).toContain('Kai, CI/CD');
    expect(el.text).toContain('Comedor Zona común');
    const alone = project({ agents: [] });
    expect(render(pageWith([alone])).text).toContain('Backend Sin agente asignado');
    expect(el.all((e) => e.tag === 'h1')).toHaveLength(1);
    expect(el.all((e) => e.tag === 'h2').map((e) => e.text)).toEqual(['Tienda', 'Notas']);
  });

  it('todos los enlaces llevan a un id que existe, aunque el id imite uno de la web', () => {
    const el = render(
      pageWith(['proyectos', 'app', 'app-t', 'app-titulo'].map((id) => project({ id }))),
    );
    const ids = el.all((e) => 'id' in e.attrs).map((e) => e.attrs['id']);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain('app');
    const links = el.all((e) => e.tag === 'a').map((e) => e.attrs['href']?.slice(1));
    expect(links).toHaveLength(5);
    for (const l of links) expect(ids).toContain(l);
  });

  it('en inglés, lo que falta sale en español y marcado como tal', () => {
    const el = render(pageWith([project()]), 'en');
    expect(el.text).toContain("Ada's projects");
    const summary = el.all((e) => e.attrs['class'] === 'summary')[0]!;
    expect([summary.text, summary.attrs['lang']]).toEqual(['Una tienda.', 'es']);
  });

  it('enseña los enlaces y las tecnologías, con el texto de Myzum', () => {
    const data = pageWith([
      project({ links: [{ kind: 'code', url: 'https://github.com/ada/x' }], stack: ['Rust'] }),
    ]);
    data.page.links = [{ kind: 'linkedin', url: 'https://www.linkedin.com/in/ada' }];
    const el = render(data);
    const out = el.all((e) => e.attrs['target'] === '_blank');
    expect(out.map((e) => [e.text, e.attrs['href']])).toEqual([
      ['LinkedIn', 'https://www.linkedin.com/in/ada'],
      ['Código (github.com)', 'https://github.com/ada/x'],
    ]);
    expect(el.text).toContain('Rust');
  });

  it('sin proyectos y sin oficina, lo dice', () => {
    expect(render(pageWith([project({ preset: 'game' })])).text).toContain('no está construido');
    expect(render(pageWith([])).text).toContain('Aún no hay proyectos públicos');
  });

  it('solo ofrece reintentar si puede servir de algo', () => {
    const buttons = (el: HTMLElement) => asFake(el).all((e) => e.tag === 'button').length;
    expect(buttons(noticeView('es', null))).toBe(0);
    expect(buttons(noticeView('es', () => undefined))).toBe(1);
  });
});

describe('palette', () => {
  it('se lee con cualquier par de fondos y cualquier acento', () => {
    const steps = ['00', '55', '80', 'aa', 'ff'];
    const colors = steps.flatMap((r) => steps.flatMap((g) => steps.map((b) => `#${r}${g}${b}`)));
    for (const [i, bgFrom] of colors.entries()) {
      for (let k = 1; k < colors.length; k += 7) {
        const bgTo = colors[(i + k) % colors.length]!;
        const p = palette({ ...THEME, bgFrom, bgTo, accent: bgTo });
        const worst = worstContrast(p.ink, p.from, p.to);
        if (worst < MIN_CONTRAST) expect.fail(`${bgFrom} a ${bgTo}: ${worst}`);
        const onAccent = worstContrast(p.onAccent, p.accent, p.accent);
        if (onAccent < MIN_CONTRAST) expect.fail(`acento ${p.accent}: ${onAccent}`);
      }
    }
  });

  it('en la ciudad siempre es de noche: el blanco se lee aunque el tema sea claro', () => {
    for (const bgFrom of ['#ffffff', '#f6e7c8', '#00ff00', '#000000', '#3b1a66']) {
      const { night } = palette({ ...THEME, bgFrom });
      expect(worstContrast('#ffffff', night, night), bgFrom).toBeGreaterThan(12);
    }
  });

  it('al atardecer y de día, el cielo es el suyo y también se lee en blanco', () => {
    for (const time of ['dusk', 'day'] as const) {
      const { night } = palette({ ...THEME, bgFrom: '#ffffff', time });
      expect(worstContrast('#ffffff', night, night), time).toBeGreaterThan(MIN_CONTRAST);
      expect(palette({ ...THEME, time }).night).toBe(night);
    }
  });

  it('respeta el tema si ya se lee', () => {
    expect(palette(THEME)).toMatchObject({ from: '#3b1a66', to: '#0f0819', ink: '#ffffff' });
  });

  it('un color que no es #rrggbb nunca llega al CSS', () => {
    const p = palette({ ...THEME, bgFrom: 'url(//evil.test)', accent: 'red;}' });
    expect(JSON.stringify(p)).not.toMatch(/evil|red/);
  });
});
