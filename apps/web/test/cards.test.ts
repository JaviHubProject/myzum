import type { PublicPage } from '@myzum/shared';
import { SHOWS, VISITOR_MODES } from '@myzum/shared';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { Activity } from '../src/activity.ts';
import { cardsView } from '../src/cards-view.ts';
import { headerView } from '../src/header.ts';
import type { Header, HeaderOptions } from '../src/header.ts';
import { looksFor, shared } from '../src/modes.ts';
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

const header = (over: Partial<HeaderOptions> = {}) => {
  const looks = over.looks ?? looksFor('safe', false).all;
  return headerView({
    locale: 'es',
    view: 'cards',
    looks,
    look: looks[0]!,
    about: null,
    live: null,
    codes: false,
    onLook: () => undefined,
    onView: () => undefined,
    onLocale: () => undefined,
    onCode: () => undefined,
    ...over,
  });
};
const group = (el: FakeElement, label: string) => el.all((e) => e.attrs['aria-label'] === label)[0];
const LOOKS = 'Qué actividad quieres ver';
const note = (h: Header) => byClass(asFake(h.el), 'note')[0]!;

describe('formas de mirar', () => {
  it('lo real solo se ofrece con un código, y en calma o simulado se puede siempre (ADR 0035)', () => {
    for (const mode of VISITOR_MODES) {
      for (const shows of [undefined, ...SHOWS]) {
        const without = looksFor(mode, false, shows);
        expect(without.all, `${mode} ${shows}`).toEqual(['calm', 'sim']);
        expect(without.first).not.toBe('live');
        const { first, all } = looksFor(mode, true, shows);
        expect(all).toContain(first);
        // Lo que su dueño ha puesto en simulado o en calma no se ofrece como real.
        expect(all.includes('live')).toBe(shows === undefined || shows === 'real');
      }
    }
  });

  it('se entra como ha dicho su dueño, primero por edificio y luego por ciudad (ADR 0046)', () => {
    expect(looksFor('sim', false).first).toBe('sim');
    expect(looksFor('safe', false).first).toBe('calm');
    expect(looksFor('sim', true).first).toBe('live');
    expect(looksFor('safe', true, 'sim').first).toBe('sim');
    expect(looksFor('sim', true, 'calm').first).toBe('calm');
    // Quien enseña lo real no quiere que sin código se vea algo inventado en su lugar.
    expect(looksFor('sim', false, 'real').first).toBe('calm');
    expect([shared(['sim', 'sim']), shared(['sim', 'live']), shared([])]).toEqual([
      'sim',
      null,
      null,
    ]);
  });

  it('con cada edificio a lo suyo no hay ninguna pulsada, y se avisa de que hay cosas inventadas', () => {
    const h = header({ looks: ['live', 'calm', 'sim'], look: 'mixed' });
    const buttons = group(asFake(h.el), LOOKS)!.all((e) => e.tag === 'button');
    expect(buttons.map((b) => b.attrs['aria-pressed'])).toEqual(['false', 'false', 'false']);
    expect(note(h).attrs['class']).toBe('note invented');
    h.refresh('mixed', { mode: 'full', state: 'waiting' });
    expect(note(h).text).toMatch(/simulado lo dice/);
    expect(note(h).attrs['class']).toContain('broken');
    // Tras pulsar una que no todos tienen, tampoco queda pulsada.
    h.refresh('live', { mode: 'full', state: 'live' });
    expect(buttons.map((b) => b.attrs['aria-pressed'])).toEqual(['true', 'false', 'false']);
    h.refresh('mixed', { mode: 'full', state: 'live' });
    expect(buttons.map((b) => b.attrs['aria-pressed'])).toEqual(['false', 'false', 'false']);
    const inside = header({ about: 'Tienda' });
    expect(group(asFake(inside.el), `${LOOKS} en Tienda`)).toBeDefined();
  });

  it('lo inventado se dice, y solo promete que no sale nada real si es verdad', () => {
    expect(group(asFake(header().el), LOOKS)!.text).toBe('En calma Simulado');
    const sim = header({ looks: ['sim'] });
    expect(group(asFake(sim.el), LOOKS)).toBeUndefined();
    expect(note(sim).text).toContain('ningún dato real');
    const live = header({ looks: ['live', 'sim'], live: { mode: 'full', state: 'live' } });
    expect(note(live).text).toContain('En directo');
    live.refresh('sim', { mode: 'full', state: 'live' });
    expect(note(live).text).toContain('inventada');
    expect(note(live).text).not.toContain('ningún dato real');
    expect(note(live).attrs['class']).toBe('note invented');
  });

  it('un código que deja de valer se explica, sin callar que lo de ahora es inventado', () => {
    const h = header({ looks: ['sim'], codes: true, live: { mode: 'safe', state: 'refused' } });
    expect(note(h).text).toMatch(/ya no vale.*inventada/);
    // Y se puede poner otro.
    expect(byClass(asFake(h.el), 'code')).toHaveLength(1);
    expect(byClass(asFake(header({ looks: ['sim'] }).el), 'code')).toHaveLength(0);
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
