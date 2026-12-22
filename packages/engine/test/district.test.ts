import { LIMITS } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { layoutDistrict } from '../src/core/district.ts';
import { DESIGNS } from '../src/three/towers.ts';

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
  it('todas pasan de la planta de la oficina y cierran por arriba y por abajo', () => {
    for (const { sections } of DESIGNS) {
      expect(sections[0]!.from).toBe(0);
      sections.slice(1).forEach((s, i) => expect(s.from).toBe(sections[i]!.to));
      expect(sections.at(-1)!.to).toBeGreaterThan(14 + 3 + 3);
    }
  });
});
