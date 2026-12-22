import { VIEWS } from './header.ts';
import type { View } from './header.ts';

const KEY = 'myzum:view';

/** La vista elegida la última vez en este navegador (ADR 0024); si no hay, las tarjetas. */
export function savedView(): View {
  try {
    const saved = localStorage.getItem(KEY);
    return VIEWS.find((v) => v === saved) ?? 'cards';
  } catch {
    return 'cards';
  }
}

export function saveView(view: View): void {
  try {
    localStorage.setItem(KEY, view);
  } catch {
    // Sin almacenamiento, la elección dura lo que la visita.
  }
}
