import { LIMITS, towerShape } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { layoutDistrict } from '../src/core/district.ts';
import { designOf, SHAPES } from '../src/three/towers.ts';

const DESIGNS = SHAPES.map((shape) => designOf([{ shape }], 0).design);

const BASE = Math.max(
  ...DESIGNS.flatMap((d) => d.sections.flatMap((s) => s.outline.flat().map(Math.abs))),
);

describe('reparto del distrito', () => {
  it('de 1 a 50 torres: una parcela para cada una, sin pisarse y en tierra firme', () => {
    for (let n = 1; n <= LIMITS.projects; n++) {
      const { parcels, quays, half } = layoutDistrict(n);
      expect(parcels, `${n}`).toHaveLength(n);
      parcels.forEach((a, i) => {
        for (const b of parcels.slice(i + 1)) {
          const apart = Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
          expect(apart, `${n}`).toBeGreaterThan(BASE * 2 + 4);
        }
        const quay = quays.find((q) => q.z === a.z);
        expect(quay, `${n}`).toBeDefined();
        expect(Math.abs(a.x) + BASE + 2).toBeLessThan(quay!.w / 2);
        expect(BASE + 2).toBeLessThan(quay!.d / 2);
        expect(Math.abs(a.x)).toBeLessThan(half.x);
        expect(Math.abs(a.z)).toBeLessThan(half.z);
      });
      // Agua entre muelles.
      quays.slice(1).forEach((q, i) => {
        expect(quays[i]!.z - q.z).toBeGreaterThan(q.d + 6);
      });
    }
  });

  it('no se alarga: con muchos proyectos crece a lo ancho y a lo hondo', () => {
    const { half } = layoutDistrict(50);
    expect(half.x / half.z).toBeLessThan(2.2);
    expect(half.x / half.z).toBeGreaterThan(0.8);
  });

  it('una cuenta rara no rompe la ciudad', () => {
    for (const n of [0, -3, 1.9]) expect(layoutDistrict(n).parcels).toHaveLength(1);
  });
});

describe('torres', () => {
  it('hay una por cada forma que admite la config, y sin elegir se reparten en orden', () => {
    expect([...SHAPES].sort()).toEqual([...towerShape.options].sort());
    const none = Array.from({ length: 13 }, () => ({}));
    const got = none.map((_, i) => designOf(none, i));
    expect(got.map((g) => DESIGNS.indexOf(g.design))).toEqual([
      0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 0,
    ]);
    expect(got.map((g) => g.lap)).toEqual([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 2]);
  });

  it('elegir una forma no cambia la de las demás, y dos iguales no se confunden', () => {
    const looks = [{}, { shape: 'spire' as const }, {}];
    const got = looks.map((_, i) => designOf(looks, i));
    expect(got.map((g) => DESIGNS.indexOf(g.design))).toEqual([0, 0, 2]);
    expect(got.map((g) => g.lap)).toEqual([0, 1, 0]);
  });

  it('todas pasan de la planta de la oficina y cierran por arriba y por abajo', () => {
    for (const { sections } of DESIGNS) {
      expect(sections[0]!.from).toBe(0);
      sections.slice(1).forEach((s, i) => expect(s.from).toBe(sections[i]!.to));
      expect(sections.at(-1)!.to).toBeGreaterThan(14 + 3 + 3);
    }
  });
});
