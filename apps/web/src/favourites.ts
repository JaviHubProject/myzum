const KEY = 'myzum:favourites';
const MOST = 100;

export interface Favourite {
  slug: string;
  name: string;
}
const isFavourite = (x: unknown): x is Favourite =>
  typeof x === 'object' &&
  x !== null &&
  /^[a-z0-9-]{3,32}$/.test(String(Reflect.get(x, 'slug'))) &&
  typeof Reflect.get(x, 'name') === 'string';

/** Ciudades guardadas en este navegador. No salen de él: Myzum no sabe a quién sigue nadie. */
export function favourites(): Favourite[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isFavourite).slice(0, MOST) : [];
  } catch {
    return [];
  }
}

/** Guarda una ciudad o la quita. Devuelve si ha quedado guardada. */
export function toggleFavourite({ slug, name }: Favourite): boolean {
  const now = favourites();
  const rest = now.filter((f) => f.slug !== slug);
  const add = rest.length === now.length;
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify(add ? [{ slug, name }, ...rest].slice(0, MOST) : rest),
    );
    return add;
  } catch {
    return false;
  }
}
