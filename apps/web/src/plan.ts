import { layoutOffice, PRESETS } from '@myzum/engine';
import type { OfficeLayout } from '@myzum/engine';
import type { PublicProject } from '@myzum/shared';
import { officeOf } from './office.ts';

/** La planta en 3D del proyecto, o null si su tipo de oficina aún no está construido. */
export function planOf(project: PublicProject, guest?: string): OfficeLayout | null {
  const preset = PRESETS[project.preset];
  // Quien viene de fuera espera en la recepción. El id lleva algo que ningún agente puede llevar.
  const guests = guest ? [{ id: '@visita', role: 'data' as const, name: guest, seat: '' }] : [];
  return preset ? layoutOffice(preset, officeOf(project), guests) : null;
}
