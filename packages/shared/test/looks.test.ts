import { describe, expect, it } from 'vitest';
import { agentLook, cityTime, pageConfig, roomItems, towerLook } from '../src/index.ts';
import { demoConfig } from './fixtures.ts';

describe('aspecto (ADR 0029)', () => {
  it('todo es opcional: una config de antes sigue valiendo y no cambia', () => {
    const before = pageConfig.parse(demoConfig());
    expect(before.projects.every((p) => p.tower === undefined)).toBe(true);
    expect(before.page.theme.time).toBeUndefined();
    expect(towerLook.parse({})).toEqual({});
  });

  it.each([
    { shape: 'castle' },
    { shape: 'SPIRE' },
    { shape: '__proto__' },
    { color: 'red' },
    { color: '#fff' },
    { color: 'url(https://evil.test)' },
    { trim: '#ffffff; background: url(x)' },
    { model: 'https://evil.test/x.glb' },
    { facade: 'glass' },
    { height: 900 },
    { extras: ['garden', 'casino'] },
    { extras: 'garden' },
    { extras: Array(6).fill('garden') },
  ])('una torre no admite %j', (look) => {
    expect(towerLook.safeParse(look).success).toBe(false);
  });

  it('un personaje o una hora fuera de la lista tampoco', () => {
    for (const v of ['../character', 'character-robot', 'constructor', '', null]) {
      expect(agentLook.safeParse(v).success, String(v)).toBe(false);
      expect(cityTime.safeParse(v).success, String(v)).toBe(false);
    }
  });

  it('los muebles son del catálogo y van a una celda (ADR 0044)', () => {
    const desk = { kind: 'desk', x: 1, z: 2, rot: 3 };
    expect(roomItems.safeParse([desk]).success).toBe(true);
    for (const bad of [
      { ...desk, kind: 'https://evil.test/x.glb' },
      { ...desk, kind: 'constructor' },
      { ...desk, x: -1 },
      { ...desk, x: 1.5 },
      { ...desk, z: 1e9 },
      { ...desk, rot: 4 },
      { ...desk, note: 'hola' },
    ]) {
      expect(roomItems.safeParse([bad]).success, JSON.stringify(bad)).toBe(false);
    }
    expect(roomItems.safeParse(Array(25).fill(desk)).success).toBe(false);
  });
});
