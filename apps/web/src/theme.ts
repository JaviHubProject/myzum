import type { PublicPage } from '@myzum/shared';

type Rgb = readonly [number, number, number];
const HEX = /^#[0-9a-f]{6}$/i;
// Blanco y negro puros: entre los dos, uno siempre llega a 4,5 sobre cualquier color liso.
const LIGHT = '#ffffff';
const DARK = '#000000';
/** Contraste mínimo de texto normal (WCAG 2.2 AA). */
export const MIN_CONTRAST = 4.5;

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as never;

const hex = (c: readonly number[]) =>
  `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

function luminance(c: Rgb): number {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** El peor contraste de una tinta sobre todo el degradado, no solo en sus extremos. */
export function worstContrast(ink: string, from: string, to: string): number {
  const [a, b, i] = [rgb(from), rgb(to), rgb(ink)];
  let worst = Infinity;
  for (let k = 0; k <= 16; k++) {
    const mix = a.map((v, n) => v + (((b[n] ?? v) - v) * k) / 16) as unknown as Rgb;
    worst = Math.min(worst, contrast(i, mix));
  }
  return worst;
}

const bestInk = (from: string, to: string): string =>
  worstContrast(LIGHT, from, to) >= worstContrast(DARK, from, to) ? LIGHT : DARK;

/** De noche, el cielo es el tono de la página. A otras horas, el suyo. */
const SKY: Record<string, string | null> = { night: null, dusk: '#5d3a66', day: '#2c6496' };

export interface Palette {
  from: string;
  to: string;
  ink: string;
  accent: string;
  onAccent: string;
  /** Cielo de la ciudad, siempre lo bastante oscuro para que se lea en blanco. */
  night: string;
  /** Tarjeta con el tono de la página, aclarado, y su tinta. */
  tint: string;
  onTint: string;
}

/**
 * Colores de la página a partir del tema del dueño. Los elige una persona, así que nada
 * garantiza que se lean: si ninguna tinta llega al mínimo sobre el degradado entero, el
 * fondo pasa a ser liso.
 */
export function palette(theme: PublicPage['page']['theme']): Palette {
  const from = HEX.test(theme.bgFrom) ? theme.bgFrom : DARK;
  let to = HEX.test(theme.bgTo) ? theme.bgTo : DARK;
  if (worstContrast(bestInk(from, to), from, to) < MIN_CONTRAST) to = from;
  const ink = bestInk(from, to);
  const accent = HEX.test(theme.accent) ? theme.accent : ink;
  const tint = hex(rgb(from).map((v) => v + (255 - v) * 0.28));
  const onAccent = bestInk(accent, accent);
  // Cuanto más claro es el fondo elegido, más se oscurece: el máximo queda en 46 de 255.
  const top = Math.max(1, ...rgb(from));
  const night =
    SKY[theme.time ?? 'night'] ?? hex(rgb(from).map((v) => (v * Math.min(top, 46)) / top));
  return { from, to, ink, accent, onAccent, night, tint, onTint: bestInk(tint, tint) };
}

export function applyTheme(style: CSSStyleDeclaration, p: Palette): void {
  style.setProperty('--from', p.from);
  style.setProperty('--to', p.to);
  style.setProperty('--ink', p.ink);
  style.setProperty('--accent', p.accent);
  style.setProperty('--on-accent', p.onAccent);
  style.setProperty('--tint', p.tint);
  style.setProperty('--on-tint', p.onTint);
}
