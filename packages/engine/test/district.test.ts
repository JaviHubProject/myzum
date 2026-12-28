import { LIMITS, towerShape } from '@myzum/shared';
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { CANAL, layoutDistrict } from '../src/core/district.ts';
import { enters } from '../src/three/city.ts';
import { designOf, SHAPES } from '../src/three/towers.ts';

const DESIGNS = SHAPES.map((shape) => designOf([{ shape }], 0).design);

const BASE = Math.max(
  ...DESIGNS.flatMap((d) => d.sections.flatMap((s) => s.outline.flat().map(Math.abs))),
);

/** Lo que sobresale una torre girada hacia el centro. */
const CORNER = BASE * Math.SQRT2;

describe('reparto del distrito', () => {
  it('de 1 a 50 torres: una parcela para cada una, sin pisarse y en tierra firme', () => {
    for (let n = 1; n <= LIMITS.projects; n++) {
      const { parcels, rings, plaza, reach } = layoutDistrict(n);
      expect(parcels, `${n}`).toHaveLength(n);
      parcels.forEach((a, i) => {
        for (const b of parcels.slice(i + 1)) {
          expect(Math.hypot(a.x - b.x, a.z - b.z), `${n}`).toBeGreaterThan(BASE * 2 + 4);
        }
        const r = Math.hypot(a.x, a.z);
        const ring = rings.find((q) => Math.abs(q.mid - r) < 0.01);
        expect(ring, `${n}`).toBeDefined();
        expect(r - BASE - 2).toBeGreaterThan(ring!.inner);
        expect(Math.hypot(r + BASE, BASE) + 1).toBeLessThan(ring!.outer);
        // Da la espalda al centro.
        expect(Math.sin(a.turn) * r).toBeCloseTo(a.x);
        expect(Math.cos(a.turn) * r).toBeCloseTo(a.z);
      });
      // Agua alrededor de la isla del centro y entre anillos.
      expect(rings[0]!.inner - plaza).toBe(CANAL);
      rings.slice(1).forEach((q, i) => expect(q.inner - rings[i]!.outer).toBe(CANAL));
      expect(rings.at(-1)!.outer).toBe(reach);
      expect(rings.reduce((sum, q) => sum + q.towers, 0)).toBe(n);
      expect(CORNER).toBeLessThan(rings[0]!.outer - rings[0]!.inner);
    }
  });

  it('crece por anillos: los de dentro se llenan primero y añadir uno no saca a nadie', () => {
    const sizes = (n: number) => layoutDistrict(n).rings.map((r) => r.towers);
    expect(sizes(6)).toEqual([6]);
    expect(sizes(8)).toEqual([8]);
    expect(sizes(9)).toEqual([8, 1]);
    expect(sizes(24)).toEqual([8, 16]);
    expect(sizes(50)).toEqual([8, 16, 26]);
    for (let n = 1; n < LIMITS.projects; n++) {
      const radius = (m: number) =>
        layoutDistrict(m).parcels.map((p) => Math.round(Math.hypot(p.x, p.z) * 10));
      expect(radius(n + 1).slice(0, n), `${n}`).toEqual(radius(n));
    }
  });

  it('una cuenta rara no rompe la ciudad', () => {
    for (const n of [0, -3, 1.9]) expect(layoutDistrict(n).parcels).toHaveLength(1);
  });
});

describe('pulsar una torre girada', () => {
  const box = { x: 30, z: 0, turn: Math.PI / 4, half: 5, tip: 20 };
  const down = (x: number, z: number) => enters(new Vector3(x, 100, z), new Vector3(0, -1, 0), box);

  it('cuenta su base girada, no la caja que la rodea', () => {
    expect(down(30, 0)).toBeCloseTo(80);
    // La esquina girada llega a 7,07 por el eje; la de la caja, no.
    expect(down(36.8, 0)).toBeCloseTo(80);
    expect(down(34.6, 4.6)).toBeNull();
  });

  it('de lado entra por la fachada, y por encima o hacia otro lado, no', () => {
    const at = (y: number, dx: number) => enters(new Vector3(0, y, 0), new Vector3(dx, 0, 0), box);
    expect(at(10, 1)).toBeCloseTo(30 - 5 * Math.SQRT2);
    expect(at(21, 1)).toBeNull();
    expect(at(10, -1)).toBeNull();
  });
});

describe('torres', () => {
  it('hay una por cada forma que admite la config, y sin elegir se reparten en orden', () => {
    expect([...SHAPES].sort()).toEqual([...towerShape.options].sort());
    const n = SHAPES.length;
    const none = Array.from({ length: n * 2 + 1 }, () => ({}));
    const got = none.map((_, i) => designOf(none, i));
    expect(got.map((g) => DESIGNS.indexOf(g.design))).toEqual(none.map((_, i) => i % n));
    expect(got.map((g) => g.lap)).toEqual(none.map((_, i) => Math.floor(i / n)));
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
