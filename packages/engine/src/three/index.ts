import { controls } from './controls.ts';
import type { OfficeOptions, OfficeView } from './controls.ts';
import { kitFor } from './kit.ts';
import { HOME, Orbit } from './orbit.ts';
import { LiveOffice } from './room.ts';
import { Stage } from './stage.ts';

export { openCity } from './city-view.ts';
export type { CityOptions, CityView } from './city-view.ts';
export type { OfficeOptions, OfficeView } from './controls.ts';
export type { RoomState } from './office.ts';
export type { HoloPage } from './projector.ts';
export { pieceShots, portraits, towerShots } from './shots.ts';
export type { PieceShots } from './shots.ts';
export type { Insets, ScreenPoint } from './stage.ts';

/** Monta la oficina de un proyecto. Falla si no hay WebGL o si faltan los modelos. */
export async function openOffice(o: OfficeOptions): Promise<OfficeView> {
  // Se entra desde lejos y desde más arriba: el "zoom" que da nombre a Myzum.
  const from = { span: 26, elevation: 1.05, azimuth: HOME.azimuth - 0.7 };
  const stage = new Stage(new Orbit(o.calm ? {} : from), o.calm);
  try {
    const kit = await kitFor(o.assets, o.layout.preset);
    const office = new LiveOffice(o.layout, kit, o.theme, o.seed);
    stage.scene.add(office.model.group);
    stage.light(0, 0, 0, 5 + 3.5);
    const { follow, ...view } = controls(stage, office, { x: 0, y: 0, z: 0, turn: 0 }, o.calm);
    stage.onStep = (dt) => {
      if (!o.calm) {
        office.step(dt);
        stage.dirty = true;
      }
      follow();
    };
    let beat = false;
    stage.onAim = () => {
      office.face(stage.camera.position);
      // Los agentes se mueven, pero a su sombra le basta con la mitad de fotogramas.
      if (o.calm || (beat = !beat)) stage.shade();
    };
    stage.onFrame = o.onFrame;
    return { ...view, start: () => stage.start(), dispose: () => stage.dispose() };
  } catch (error) {
    stage.dispose();
    throw error;
  }
}
