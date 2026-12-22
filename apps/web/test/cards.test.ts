import type { PublicPage, VisitorMode } from '@myzum/shared';
import { VISITOR_MODES } from '@myzum/shared';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Activity } from '../src/activity.ts';
import { cardsView } from '../src/cards-view.ts';
import { headerView } from '../src/header.ts';
import { allowedModes } from '../src/modes.ts';
import { Ring } from '../src/ring.ts';
import { asFake, fakeDocument } from './fake-dom.ts';
import type { FakeElement } from './fake-dom.ts';

beforeAll(() => void vi.stubGlobal('document', fakeDocument));

const page = (n: number): PublicPage => ({
  mode: 'safe',
  page: {
    slug: 'ada-demo',
    displayName: 'Ada Demo',
    title: { es: 'Los proyectos de Ada' },
    theme: { bgFrom: '#3b1a66', bgTo: '#0f0819', accent: '#ffd24a', font: 'outfit' },
    defaultMode: 'safe',
  },
  projects: Array.from({ length: n }, (_, i) => ({
    id: `p-${i}`,
    name: `<b>Proyecto ${i}</b>`,
    summary: { es: 'Resumen.' },
    preset: i % 2 ? 'homelab' : 'web-app',
  })),
});
const cards = (n: number, calm = false, onEnter = vi.fn()) =>
  asFake(
    cardsView(page(n), {
      locale: 'es',
      front: 0,
      calm,
      activity: new Activity([]),
      onFront: () => undefined,
      onEnter,
    }).el,
  );
const byClass = (el: FakeElement, name: string) =>
  el.all((e) => (e.attrs['class'] ?? '').split(' ').includes(name));

const header = (assigned: VisitorMode, onMode = vi.fn()) =>
  asFake(
    headerView({
      locale: 'es',
      view: 'cards',
      assigned,
      mode: assigned,
      onMode,
      onView: () => undefined,
      onLocale: () => undefined,
    }),
  );
const group = (el: FakeElement, label: string) => el.all((e) => e.attrs['aria-label'] === label)[0];
const MODES = 'Cuánto detalle quieres ver';

describe('modos de visita', () => {
  it('nunca se ofrece uno más abierto que el que asignó el servidor (ADR 0015)', () => {
    const detail = (m: VisitorMode) => VISITOR_MODES.indexOf(m); // full, safe, sim
    for (const assigned of VISITOR_MODES) {
      const modes = allowedModes(assigned);
      expect(modes[0]).toBe(assigned);
      for (const m of modes) expect(detail(m)).toBeGreaterThanOrEqual(detail(assigned));
    }
    expect(allowedModes('full')).toEqual(['full', 'safe', 'sim']);
    expect(allowedModes('otro' as VisitorMode)).toEqual([]);
  });

  it('la cabecera solo pinta esos, y cambiar actualiza la explicación', () => {
    expect(group(header('safe'), MODES)!.text).toBe('Seguro Simulación');
    expect(group(header('sim'), MODES)).toBeUndefined();
    const onMode = vi.fn();
    const el = header('full', onMode);
    expect(byClass(el, 'note')[0]!.text).toContain('Modo completo');
    group(el, MODES)!
      .all((e) => e.tag === 'button')[2]!
      .fire('click');
    expect(onMode).toHaveBeenCalledWith('sim');
    expect(byClass(el, 'note')[0]!.text).toContain('Modo simulación');
    // Elegida por quien mira, no puede prometer que el servidor no envió nada.
    expect(byClass(el, 'note')[0]!.text).not.toContain('ningún dato real');
    expect(byClass(header('sim'), 'note')[0]!.text).toContain('ningún dato real');
  });
});

describe('vista de tarjetas', () => {
  it('una tarjeta y un nombre por proyecto, con el texto como texto', () => {
    const el = cards(3);
    expect(byClass(el, 'card')).toHaveLength(3);
    expect(byClass(el, 'names')[0]!.all((e) => e.tag === 'button')).toHaveLength(3);
    expect(byClass(el, 'card-name')[0]!.children).toEqual(['<b>Proyecto 0</b>']);
    expect(byClass(el, 'card-foot').map((e) => e.text)).toEqual([
      '8 salas, 6 agentes',
      'Este tipo de oficina todavía no está construido.',
      '8 salas, 6 agentes',
    ]);
  });

  it('la de delante se abre; otra, con ratón, primero viene al frente', () => {
    const onEnter = vi.fn();
    const el = cards(3, false, onEnter);
    const all = byClass(el, 'card');
    const stage = byClass(el, 'stage')[0]!;
    // Tres tarjetas en arco: 0 y 1 se pisan entre x=50 y x=100; la 2 está detrás, a 120°.
    const place = (i: number, left: number, right: number) =>
      (all[i]!.box = { left, right, top: 0, bottom: 100 });
    place(0, 0, 100);
    place(1, 50, 150);
    place(2, 0, 300);
    const press = (clientX: number) => stage.fire('click', { detail: 1, clientX, clientY: 50 });
    press(400); // fondo
    press(250); // la de detrás, que viene al frente
    press(120); // la 1, que viene al frente
    expect(onEnter).not.toHaveBeenCalled();
    press(75); // donde se pisan, gana la de delante
    vi.stubGlobal('document', { ...fakeDocument, activeElement: all[1] });
    stage.fire('click', { detail: 0 }); // teclado
    expect(onEnter.mock.calls.map((c) => (c[0] as { id: string }).id)).toEqual(['p-0', 'p-1']);
  });

  it('en un anillo grande, las que no se pintan tampoco se pulsan', () => {
    const onEnter = vi.fn();
    const el = cards(40, false, onEnter);
    // La 20 está justo detrás: aunque el toque caiga en su sitio, no cuenta.
    byClass(el, 'card')[20]!.box = { left: 0, right: 100, top: 0, bottom: 100 };
    const to = vi.spyOn(Ring.prototype, 'to');
    byClass(el, 'stage')[0]!.fire('click', { detail: 1, clientX: 50, clientY: 50 });
    expect(to).not.toHaveBeenCalled();
    to.mockRestore();
  });

  it('el giro se puede parar, y no hay botón si nada se mueve', () => {
    const pause = byClass(cards(3), 'pause')[0]!;
    expect(pause.text).toBe('Parar el giro');
    pause.fire('click');
    expect(pause.text).toBe('Volver a girar');
    expect(byClass(cards(3, true), 'pause')).toHaveLength(0);
    expect(byClass(cards(1), 'pause')).toHaveLength(0);
  });

  it('sin proyectos no se rompe', () => {
    const view = cardsView(page(0), {
      locale: 'es',
      front: 0,
      calm: false,
      activity: new Activity([]),
      onFront: () => undefined,
      onEnter: () => undefined,
    });
    view.start();
    view.stop();
    expect(asFake(view.el).text).toContain('Aún no hay proyectos públicos');
  });
});
