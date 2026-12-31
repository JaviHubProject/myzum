import { CATALOG, checkItems, footprint, usualItems } from '@myzum/engine';
import type { FurnitureKind, Project, RoomItem } from '@myzum/shared';
import { h } from '../dom.ts';
import { textIn } from '../i18n.ts';
import { planOf } from '../plan.ts';
import { nameOf, search, SHELF_IDS, shelfName, toneOf } from './catalogue.ts';
import type { Entry, ShelfId } from './catalogue.ts';
import { put } from './draft.ts';
import type { Room } from './draft.ts';
import { button } from './fields.ts';
import type { Desk } from './panels.ts';

/** El mismo tope que comprueba el servidor (`packages/shared`): importarlo de allí traería zod entero. */
export const MAX_ITEMS = 36;

/**
 * El plano de una sala (ADR 0044): se elige un mueble y se pulsa dónde va; se pulsa uno puesto para
 * moverlo, girarlo o quitarlo. Son botones, así que también se maneja con el teclado.
 */
export function furnishPanel(d: Desk, p: Project, room: Room): HTMLElement[] {
  const t = d.s.furnish;
  const named = (kind: FurnitureKind) => nameOf(kind, d.locale);
  const plan = planOf(p)?.preset;
  const rect = plan?.rooms.find((r) => r.id === room.id)?.rect;
  const back = button(t.back, () => d.go({ at: 'project', id: p.id, tab: 'people' }), 'back');
  if (!plan || !rect) return [back];
  const { doors } = plan;

  const floor = h('div', { class: 'floor', role: 'group', 'aria-label': t.floor });
  floor.style.gridTemplateColumns = `repeat(${rect.w}, 1fr)`;
  const tools = h('div', { class: 'row' });
  const now = () => room.items ?? usualItems(room.kind, rect.w);
  /** Por qué no ha podido ser, al lado del plano: la barra de arriba queda lejos. */
  const note = h('p', { class: 'wrong', role: 'alert' });
  const say = (text: string) => note.replaceChildren(text);
  let chosen: number | null = null;
  let brush: FurnitureKind | null = null;
  const chips = new Map<FurnitureKind, HTMLButtonElement>();

  /** Lo cambia si cabe; si no, dice por qué. `at` es el que se está poniendo o moviendo. */
  function commit(next: RoomItem[], at: number | null): boolean {
    if (rect && at !== null) {
      const was = checkItems(rect, doors, now());
      const is = checkItems(rect, doors, next);
      // Tampoco puede echar a otro que ya estaba.
      const why = is[at] ?? is.find((x, i) => x !== null && i < was.length && was[i] === null);
      if (why) {
        say(t.refused[why]);
        return false;
      }
    }
    d.change('', () => (room.items = next));
    return true;
  }

  function press(x: number, z: number): void {
    const items = now();
    if (brush !== null) {
      if (items.length >= MAX_ITEMS) return say(t.full);
      if (!commit([...items, { kind: brush, x, z, rot: 0 }], items.length)) return;
      chosen = items.length;
      brush = null;
    } else if (chosen !== null) {
      const moved = items.map((it, i) => (i === chosen ? { ...it, x, z } : it));
      if (!commit(moved, chosen)) return;
    } else return say(t.pickFirst);
    paint();
  }

  function turn(): void {
    if (chosen === null) return;
    const at = chosen;
    const next = now().map((it, i) => (i === at ? { ...it, rot: (it.rot + 1) % 4 } : it));
    if (commit(next, at)) paint();
  }
  function drop(): void {
    const next = now().filter((_, i) => i !== chosen);
    chosen = null;
    commit(next, null);
    paint();
  }

  function paint(): void {
    if (!rect) return;
    say('');
    const items = now();
    const refused = checkItems(rect, doors, items);
    const cells: HTMLElement[] = [];
    for (let z = 0; z < rect.d; z++) {
      for (let x = 0; x < rect.w; x++) {
        const [i, j] = [rect.x + x, rect.z + z];
        const door = doors.some((o) => Math.abs(o.i - i) + Math.abs(o.j - j) === 1);
        const cell = h('button', { type: 'button', class: door ? 'cell door' : 'cell' });
        cell.setAttribute('aria-label', door ? t.doorAt(x + 1, z + 1) : t.cellAt(x + 1, z + 1));
        cell.style.gridArea = `${z + 1} / ${x + 1}`;
        cell.addEventListener('click', () => press(x, z));
        cells.push(cell);
      }
    }
    const pieces = items.flatMap((it, i) => {
      if (refused[i] !== null) return [];
      const size = footprint(it);
      const flat = CATALOG[it.kind].flat ? ' flat' : '';
      const b = h(
        'button',
        { type: 'button', class: `piece ${toneOf(it.kind)}${flat}` },
        // En una sala ancha las celdas son pequeñas: basta el principio del nombre.
        h('span', {}, rect.w > 8 && size.w === 1 ? named(it.kind).slice(0, 3) : named(it.kind)),
      );
      b.title = named(it.kind);
      b.setAttribute('aria-label', t.pieceAt(named(it.kind), it.x + 1, it.z + 1));
      b.setAttribute('aria-pressed', String(i === chosen));
      b.style.gridArea = `${it.z + 1} / ${it.x + 1} / span ${size.d} / span ${size.w}`;
      b.addEventListener('click', () => {
        // Con un mueble en la mano, encima de una alfombra se pone; si no, se elige lo que hay.
        if (brush !== null) return press(it.x, it.z);
        chosen = i === chosen ? null : i;
        paint();
      });
      return [b];
    });
    floor.replaceChildren(...cells, ...pieces);
    for (const [kind, b] of chips) b.setAttribute('aria-pressed', String(kind === brush));
    const it = chosen === null ? undefined : items[chosen];
    tools.replaceChildren(
      ...(it
        ? [
            h('strong', {}, named(it.kind)),
            ...(CATALOG[it.kind].fixed ? [] : [button(t.turn, turn)]),
            button(t.copy, () => {
              [brush, chosen] = [it.kind, null];
              paint();
            }),
            button(t.drop, drop, 'danger'),
          ]
        : [h('span', { class: 'hint' }, brush === null ? t.hint : t.place(named(brush)))]),
    );
  }

  /** Una pieza del catálogo, con su dibujo. */
  const chip = ({ kind }: Entry) => {
    const b = h(
      'button',
      { type: 'button', class: 'choice', 'aria-pressed': String(kind === brush) },
      d.piece(kind),
      h('span', {}, named(kind)),
    );
    b.addEventListener('click', () => {
      brush = brush === kind ? null : kind;
      chosen = null;
      paint();
      floor.scrollIntoView({ block: 'nearest' });
    });
    chips.set(kind, b);
    return b;
  };
  const shown = h('div', { class: 'options' });
  const count = h('p', { class: 'hint', role: 'status' });
  const tabs = SHELF_IDS.map((id) => {
    const b = button(shelfName(id, d.locale), () => {
      field.value = '';
      open(id);
    });
    return [id, b] as const;
  });
  /** Enseña una categoría o, si se busca algo, lo que haya en todas. */
  function open(id: ShelfId | null): void {
    shelf = id ?? shelf;
    const found = search(field.value);
    const list = field.value.trim() ? found : found.filter((e) => e.shelf === shelf);
    chips.clear();
    shown.replaceChildren(...list.map(chip));
    count.replaceChildren(field.value.trim() ? t.found(list.length) : '');
    for (const [key, b] of tabs) {
      b.setAttribute('aria-pressed', String(!field.value.trim() && key === shelf));
    }
  }
  const field = h('input', { type: 'search', 'aria-label': t.search });
  field.placeholder = t.search;
  field.addEventListener('input', () => open(null));
  let shelf: ShelfId = SHELF_IDS[0] ?? 'work';

  const all = [
    back,
    h('h3', {}, t.title(textIn(room.name, d.locale))),
    floor,
    note,
    tools,
    h('h3', {}, t.shelves),
    h('div', { class: 'field' }, field),
    h(
      'div',
      { class: 'shelves', role: 'group', 'aria-label': t.shelves },
      ...tabs.map(([, b]) => b),
    ),
    count,
    h('div', { class: 'choices pictures' }, shown),
    button(t.reset, () => {
      chosen = null;
      d.change('', () => put(room, 'items', undefined));
      paint();
    }),
  ];
  open(null);
  paint();
  return all;
}
