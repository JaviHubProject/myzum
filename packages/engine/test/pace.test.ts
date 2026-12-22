import { describe, expect, it } from 'vitest';
import { LEVELS, Pace } from '../src/three/pace.ts';

/** Dibuja `seconds` en un equipo que tarda `cost(escalón)` ms en cada fotograma. */
function draw(pace: Pace, cost: (level: number) => number, seconds = 60): number[] {
  const seen = [pace.index];
  for (let t = 0; t < seconds * 1000;) {
    const ms = cost(pace.index);
    t += ms;
    if (pace.frame(ms)) seen.push(pace.index);
  }
  return seen;
}

describe('detalle según el equipo', () => {
  it('un equipo que va sobrado no pierde nada', () => {
    expect(draw(new Pace(), () => 16.7)).toEqual([0]);
  });

  it('baja solo hasta que va fluido, y ahí se queda', () => {
    expect(draw(new Pace(), (l) => [40, 30, 18, 12, 10][l]!)).toEqual([0, 1, 2]);
  });

  it('un equipo sin gráfica llega al mínimo en pocos segundos', () => {
    const cost = (l: number) => [280, 190, 120, 80, 60][l]!;
    expect(draw(new Pace(), cost, 12).at(-1)).toBe(LEVELS.length - 1);
  });

  it('si la pantalla va a 30 por ahorro de energía, no pierde nitidez a cambio de nada', () => {
    expect(draw(new Pace(), () => 33.3)).toEqual([0, 1, 0]);
  });

  it('si el último escalón no ayuda, se deshace', () => {
    expect(draw(new Pace(), (l) => [60, 40, 28, 28, 28][l]!)).toEqual([0, 1, 2, 3, 2]);
  });

  it('volver de otra pestaña o un tirón suelto no cuentan', () => {
    const pace = new Pace();
    let i = 0;
    expect(draw(pace, () => (++i % 200 === 0 ? 30_000 : i % 20 === 0 ? 90 : 16.7), 300)).toEqual([
      0,
    ]);
  });

  it('una pestaña casi dormida no es un equipo lento', () => {
    expect(draw(new Pace(), () => 1500)).toEqual([0]);
  });

  it('lo aprendido vale para la siguiente escena, y nunca se sale de la tabla', () => {
    expect(new Pace(3).level).toEqual(LEVELS[3]);
    expect(new Pace(99).index).toBe(LEVELS.length - 1);
    expect(new Pace(-1).index).toBe(0);
    // Empieza ya bajado y va bien: no lo toca.
    expect(draw(new Pace(2), () => 16)).toEqual([2]);
  });
});
