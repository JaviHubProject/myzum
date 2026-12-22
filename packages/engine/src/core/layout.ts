import type { AgentLook, AgentRole, LocalizedText, RoomKind } from '@myzum/shared';
import type { AgentDef, PresetDef, RoomDef } from './preset.ts';

/** Una sala tal y como la cuenta el proyecto: con su nombre y con quién trabaja en ella. */
export interface OfficeRoom {
  id: string;
  kind: RoomKind;
  name: LocalizedText;
  agents: readonly {
    id: string;
    name: string;
    role: AgentRole;
    look?: AgentLook | undefined;
  }[];
}

export interface OfficeLayout {
  /** El preset con las salas, los nombres y los agentes del proyecto. */
  preset: PresetDef;
  /** Qué sala del proyecto ocupa cada hueco del preset. */
  slots: ReadonlyMap<string, OfficeRoom>;
  /** Salas del preset que el proyecto no usa: se dejan vacías. */
  empty: ReadonlySet<string>;
}

/** Zonas comunes: están siempre, porque son la cafetera y la entrada. */
const COMMON: ReadonlySet<RoomKind> = new Set(['kitchen', 'reception']);

/**
 * Encaja las salas de un proyecto en la planta de su preset. Cada sala ocupa el hueco de su
 * mismo tipo y, si ya está cogido, el primero libre. Los agentes se sientan en su sala; si no
 * quedan sillas, en cualquier otra ocupada.
 *
 * La planta tiene un tamaño fijo: lo que no quepa no se dibuja, pero sigue en el panel y en
 * el modo texto, que leen la lista completa.
 */
export function layoutOffice(preset: PresetDef, rooms: readonly OfficeRoom[]): OfficeLayout {
  const slots = new Map<string, OfficeRoom>();
  const colors = new Map(preset.rooms.map((r) => [r.kind, r.color]));
  const isFree = (r: RoomDef) => !slots.has(r.id);

  const homeless: OfficeRoom[] = [];
  for (const room of rooms) {
    const slot = preset.rooms.find((r) => r.kind === room.kind && isFree(r));
    if (slot) slots.set(slot.id, room);
    else homeless.push(room);
  }
  for (const room of homeless) {
    const slot = preset.rooms.find((r) => isFree(r) && !COMMON.has(r.kind));
    if (slot) slots.set(slot.id, room);
  }

  const taken = new Set<string>();
  const agents: AgentDef[] = [];
  const sit = (who: OfficeRoom['agents'][number], inRoom: (slot: string) => boolean): boolean => {
    const seat = preset.seats.find((s) => !taken.has(s.id) && inRoom(s.room));
    if (!seat) return false;
    taken.add(seat.id);
    agents.push({ id: who.id, role: who.role, name: who.name, seat: seat.id, look: who.look });
    return true;
  };
  const standing: OfficeRoom['agents'][number][] = [];
  for (const [slot, room] of slots) {
    for (const a of room.agents) if (!sit(a, (s) => s === slot)) standing.push(a);
  }
  for (const a of standing) sit(a, (s) => slots.has(s));

  const empty = new Set(
    preset.rooms.filter((r) => isFree(r) && !COMMON.has(r.kind)).map((r) => r.id),
  );
  const keep = <T extends { room: string }>(items: readonly T[]) =>
    items.filter((f) => !empty.has(f.room));
  return {
    slots,
    empty,
    preset: {
      ...preset,
      rooms: preset.rooms.map((r) => {
        const own = slots.get(r.id);
        if (!own) return r;
        return { ...r, kind: own.kind, name: own.name, color: colors.get(own.kind) ?? r.color };
      }),
      furniture: keep(preset.furniture),
      procedural: keep(preset.procedural),
      agents,
    },
  };
}
