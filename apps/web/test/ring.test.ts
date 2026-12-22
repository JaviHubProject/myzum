import { describe, expect, it } from 'vitest';
import { Ring, shortAngle } from '../src/ring.ts';

const run = (ring: Ring, seconds: number, opts = { spin: true, calm: false }) => {
  for (let t = 0; t < seconds; t += 1 / 60) ring.tick(1 / 60, opts);
};
const still = { spin: false, calm: false };

describe('anillo de tarjetas', () => {
  it('de 1 a 50 proyectos, cualquiera puede ponerse delante', () => {
    for (let n = 1; n <= 50; n++) {
      const ring = new Ring(n);
      expect(ring.closed, `${n}`).toBe(n >= 6);
      for (const i of [n - 1, 0, n >> 1]) {
        ring.to(i);
        run(ring, 3, still);
        expect(ring.front, `${i} de ${n}`).toBe(i);
        expect(Math.abs(ring.angleOf(i))).toBeLessThan(0.1);
      }
    }
  });

  it('gira solo, y retoma el giro después de elegir o de arrastrar', () => {
    const ring = new Ring(8);
    run(ring, 6);
    expect(ring.rot).toBeGreaterThan(20);
    ring.to(3);
    run(ring, 3);
    expect(ring.front).toBe(3);
    run(ring, 9);
    expect(ring.front).not.toBe(3);
    ring.grab();
    ring.drag(-100, 0);
    ring.drop();
    const after = ring.rot;
    run(ring, 10);
    expect(ring.rot).toBeGreaterThan(after + 20);
  });

  it('no se mueve solo si se para, si se agarra o con movimiento reducido', () => {
    const ring = new Ring(8);
    run(ring, 9, still);
    run(ring, 9, { spin: true, calm: true });
    ring.grab();
    run(ring, 9);
    expect(ring.rot).toBe(0);
  });

  it('con movimiento reducido, elegir es inmediato', () => {
    const ring = new Ring(8);
    ring.to(5);
    ring.tick(1 / 60, { spin: true, calm: true });
    expect(ring.front).toBe(5);
  });

  it('con pocas tarjetas se mece sin salirse, en vez de girar en vacío', () => {
    const ring = new Ring(3);
    const seen = new Set<number>();
    for (let t = 0; t < 60 * 60; t++) {
      ring.tick(1 / 60, { spin: true, calm: false });
      seen.add(ring.front);
      expect(ring.rot).toBeGreaterThanOrEqual(0);
      expect(ring.rot).toBeLessThanOrEqual(120);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
    expect(ring.move(-9)).toBe(0);
    expect(ring.move(9)).toBe(2);
  });

  it('va por el camino corto y las flechas dan la vuelta', () => {
    const ring = new Ring(8);
    expect(ring.move(-1)).toBe(7);
    expect(ring.move(-1)).toBe(6); // pulsación rápida: cuenta desde el destino
    run(ring, 3, still);
    expect(ring.rot).toBeCloseTo(-90, 1);
    expect([190, -190, 540, 0].map(shortAngle)).toEqual([-170, 170, -180, 0]);
  });

  it('se inclina arrastrando y con el teclado, con topes', () => {
    const ring = new Ring(8);
    ring.grab();
    ring.drag(0, 100);
    expect(ring.tilt).toBeCloseTo(21);
    ring.drag(0, 9999);
    expect(ring.tilt).toBe(40);
    ring.drop();
    ring.lean(-999);
    expect(ring.tilt).toBe(-32);
  });
});
