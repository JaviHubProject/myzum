import { layoutOffice, PRESETS } from '@myzum/engine';
import type { OfficeLayout } from '@myzum/engine';
import type {
  AgentLook,
  AgentRole,
  LocalizedText,
  PublicProject,
  RoomItem,
  RoomKind,
} from '@myzum/shared';

export interface AgentView {
  id: string;
  name: string;
  role: AgentRole;
  look?: AgentLook | undefined;
}
export interface RoomView {
  id: string;
  kind: RoomKind;
  name: LocalizedText;
  items?: readonly RoomItem[] | undefined;
  agents: AgentView[];
}

/**
 * Salas de un proyecto y quién trabaja en cada una: lo que personalizó el dueño y, si no
 * tocó nada, lo del preset. Una lista vacía significa que ese tipo de oficina aún no existe.
 * La usan el modo texto y la oficina en 3D: las dos cuentan lo mismo.
 */
export function officeOf(project: PublicProject): RoomView[] {
  const preset = PRESETS[project.preset];
  const rooms: RoomView[] = (project.rooms ?? preset?.rooms ?? []).map((r) => ({
    id: r.id,
    kind: r.kind,
    name: r.name,
    ...('items' in r && { items: r.items }),
    agents: [],
  }));

  if (project.agents) {
    for (const a of project.agents) {
      const room = rooms.find((r) => r.id === a.room);
      room?.agents.push({ id: a.id, name: a.name, role: a.role, look: a.look });
    }
    return rooms;
  }

  // Agentes del preset sobre salas del dueño: cada uno va a la sala de su mismo tipo. Si el
  // dueño quitó esa sala, el agente no aparece.
  for (const a of preset?.agents ?? []) {
    const seat = preset?.seats.find((s) => s.id === a.seat);
    const kind = preset?.rooms.find((r) => r.id === seat?.room)?.kind;
    const room = rooms.find((r) => r.kind === kind);
    room?.agents.push({ id: a.id, name: a.name, role: a.role });
  }
  return rooms;
}

/** La planta en 3D del proyecto, o null si su tipo de oficina aún no está construido. */
export function planOf(project: PublicProject, guest?: string): OfficeLayout | null {
  const preset = PRESETS[project.preset];
  // Quien viene de fuera espera en la recepción. El id lleva algo que ningún agente puede llevar.
  const guests = guest ? [{ id: '@visita', role: 'data' as const, name: guest, seat: '' }] : [];
  return preset ? layoutOffice(preset, officeOf(project), guests) : null;
}
