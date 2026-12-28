import { AGENT_ROLES, agentLook, towerExtra, towerHeight, towerShape } from '@myzum/shared';
import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Plane } from 'three';
import { describe, expect, it } from 'vitest';
import assets from '../presets/web-app.assets.json' with { type: 'json' };
import { createRng } from '../src/core/rng.ts';
import { Builder } from '../src/three/builder.ts';
import { dress } from '../src/three/extras.ts';
import { designOf, growth } from '../src/three/towers.ts';
import { characterOf, CHARACTERS, flatten, LOOKS } from '../src/three/kit.ts';
import { HOME, Orbit } from '../src/three/orbit.ts';
import { sheetTurn } from '../src/three/projector.ts';

describe('proyector', () => {
  it('la hoja gira sobre sí misma y siempre enseña la cara, se mire desde donde se mire', () => {
    const seen = new Set<number>();
    for (const view of [0, 2, -3]) {
      for (let angle = 0; angle < 30; angle += 0.05) {
        const { rotation, page } = sheetTurn(angle, view, 3);
        expect(Math.abs(rotation - view)).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
        seen.add(page);
      }
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
    expect(sheetTurn(1.2, 1.2, 1)).toEqual({ rotation: 1.2, page: 0 });
  });
});

describe('torres', () => {
  it('cada forma, con cualquier altura, tapa la oficina y cabe en su solar', () => {
    for (const shape of towerShape.options) {
      for (const height of [undefined, ...towerHeight.options]) {
        const look = { shape, ...(height && { height }) };
        const { design, lap } = designOf([look], 0);
        const extra = growth(design, look, lap, 0);
        const [first] = design.sections;
        expect(first!.to + extra, shape).toBeGreaterThanOrEqual(17);
        const xs = first!.outline.map((p) => Math.abs(p[0]));
        const zs = first!.outline.map((p) => Math.abs(p[1]));
        expect(Math.max(...xs), shape).toBeLessThanOrEqual(8);
        expect(Math.min(Math.max(...xs), Math.max(...zs)), shape).toBeGreaterThan(5.5);
        // Cada tramo empieza donde acaba el anterior.
        design.sections.slice(1).forEach((s, i) => expect(s.from).toBe(design.sections[i]!.to));
      }
    }
  });

  it('cada accesorio pone algo, en cualquier forma, y nada queda bajo el suelo', () => {
    const solid = new MeshStandardMaterial();
    for (const shape of towerShape.options) {
      const { design } = designOf([{ shape }], 0);
      const body = {
        sections: design.sections,
        height: design.sections.at(-1)!.to,
        trim: '#ffd24a',
        tint: design.tint,
        rng: createRng(3),
        cut: new Plane(),
        sunny: false,
      };
      for (const extra of towerExtra.options) {
        const { ground, wall, neon, sky } = dress([extra], body, solid);
        const group = new Group().add(...[ground, wall, neon, sky].filter((x) => x !== null));
        const box = new Box3().setFromObject(group);
        expect(box.isEmpty(), `${shape} ${extra}`).toBe(false);
        expect(box.min.y, `${shape} ${extra}`).toBeGreaterThan(-0.6);
        expect(Number.isFinite(box.max.length()), `${shape} ${extra}`).toBe(true);
      }
    }
  });
});

describe('modelos', () => {
  it('cada rol tiene un personaje que el pipeline compila', () => {
    for (const role of AGENT_ROLES) {
      expect(assets.characters.models, role).toContain(LOOKS[role].character);
    }
  });

  it('cada aspecto que admite la config es un personaje que el pipeline compila', () => {
    for (const look of agentLook.options) {
      expect(assets.characters.models, look).toContain(CHARACTERS[look]);
      expect(characterOf({ role: 'backend', look })).toBe(CHARACTERS[look]);
    }
    expect(new Set(Object.values(CHARACTERS)).size).toBe(agentLook.options.length);
    expect(characterOf({ role: 'backend' })).toBe(LOOKS.backend.character);
  });

  it('funde un mueble girado y escalado, apoyado en el suelo y centrado', () => {
    // Como los de Kenney: origen en una esquina y hundido, con el nodo desplazado.
    const box = new Mesh(new BoxGeometry(2, 1, 1), new MeshStandardMaterial({ name: 'wood' }));
    box.position.set(5, 0.25, -3);
    const model = flatten(new Group().add(box));
    expect(model.size.toArray()).toEqual([2, 1, 1]);
    const b = new Builder('#ffd24a');
    b.put(model, { x: 10, z: 20, rot: Math.PI / 2, scale: 0.5 });
    b.put(model, { x: 0, z: 0 });
    expect(b.vertices).toBe(72);
    const mesh = b.mesh(new MeshStandardMaterial());
    const at = mesh.geometry.getAttribute('position');
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    for (let i = 0; i < 36; i++) {
      xs.push(at.getX(i));
      ys.push(at.getY(i));
      zs.push(at.getZ(i));
    }
    // Girado un cuarto de vuelta, el largo (1) queda en z y el fondo (0,5) en x.
    expect([Math.min(...xs), Math.max(...xs)].map((v) => +v.toFixed(4))).toEqual([9.75, 10.25]);
    expect([Math.min(...ys), Math.max(...ys)].map((v) => +v.toFixed(4))).toEqual([0, 0.5]);
    expect([Math.min(...zs), Math.max(...zs)].map((v) => +v.toFixed(4))).toEqual([19.5, 20.5]);
  });
});

describe('cámara', () => {
  const settle = (o: Orbit) => {
    for (let i = 0; i < 600; i++) o.tick(1 / 60, false);
  };

  it('llega al destino con suavidad y luego se queda quieta', () => {
    const o = new Orbit({ span: 26 });
    expect(o.tick(1 / 60, false)).toBe(true);
    expect(o.now.span).toBeGreaterThan(HOME.span);
    settle(o);
    expect(o.now.span).toBe(HOME.span);
    expect(o.tick(1 / 60, false)).toBe(false);
  });

  it('con movimiento reducido llega en un fotograma', () => {
    const o = new Orbit();
    o.focus(3, -2, 5);
    o.tick(1 / 60, true);
    expect(o.now).toMatchObject({ x: 3, z: -2, span: 5 });
  });

  it('no deja meterse bajo el suelo, volcar ni alejarse sin fin', () => {
    const o = new Orbit();
    o.drag(0, -9999);
    expect(o.goal.elevation).toBeGreaterThan(0.1);
    o.drag(0, 9999);
    expect(o.goal.elevation).toBeLessThan(Math.PI / 2);
    o.zoom(1000);
    expect(o.goal.span).toBeGreaterThan(1);
    o.zoom(0.0001);
    expect(o.goal.span).toBeLessThan(40);
  });

  it('al volver a la vista general se conserva el giro elegido', () => {
    const o = new Orbit();
    o.drag(200, 0);
    const { azimuth } = o.goal;
    o.focus(4, 4, 4);
    o.reset();
    expect(o.goal).toMatchObject({ azimuth, x: 0, z: 0, span: HOME.span });
  });
});
