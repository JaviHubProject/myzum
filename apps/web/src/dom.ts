/**
 * Único constructor de DOM de la web (ADR 0010): `createElement` y texto. No admite HTML,
 * manejadores en atributos, estilos en línea ni etiquetas que carguen o ejecuten algo.
 */
type SafeTag = Exclude<
  keyof HTMLElementTagNameMap,
  'script' | 'style' | 'link' | 'meta' | 'base' | 'iframe' | 'object' | 'embed' | 'template'
>;
export type Child = Node | string | null;
export type Attrs = Record<string, string | null>;

const TAGS = /^(?:script|style|link|meta|base|iframe|object|embed|template)$/i;
const ATTR = /^(?:id|class|href|lang|type|title|role|tabindex|for|aria-[a-z]+)$/;
/**
 * Solo enlaces internos: una ruta propia (nunca `//otro-host`) o un ancla. Sin espacios ni
 * controles: el navegador quita tabuladores y saltos, y `/<tab>/otro-host` saldría fuera.
 */
const INTERNAL = /^(?:#|\/(?![/\\]))[\x21-\x7e]*$/;

export function h<K extends SafeTag>(
  tag: K,
  attrs: Attrs = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  if (TAGS.test(tag)) throw new Error(`h(): etiqueta no permitida <${tag}>`);
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === null) continue;
    if (!ATTR.test(name)) throw new Error(`h(): atributo no permitido "${name}"`);
    if (name === 'href' && !INTERNAL.test(value)) throw new Error('h(): enlace no interno');
    el.setAttribute(name, value);
  }
  // `append` convierte las cadenas en nodos de texto: nunca se interpretan como HTML.
  el.append(...children.filter((c) => c !== null));
  return el;
}

/** Una página del CV en imagen, o su PDF. Las direcciones salen del slug y de un número: de nada más. */
export function cvUrl(slug: string, page?: number): string {
  if (!/^[a-z0-9-]{3,32}$/.test(slug)) throw new Error('cvUrl(): slug no válido');
  if (page === undefined) return `/cv/${slug}/cv.pdf`;
  if (!Number.isInteger(page) || page < 1) throw new Error('cvUrl(): página no válida');
  return `/cv/${slug}/${page}.png`;
}

/** Único sitio que crea una imagen: solo páginas del CV de esta misma web. */
export function cvImage(slug: string, page: number, alt: string): HTMLImageElement {
  const img = document.createElement('img');
  // La ficha está cerrada hasta que alguien la abre: antes no se pide nada.
  img.setAttribute('loading', 'lazy');
  img.setAttribute('src', cvUrl(slug, page));
  img.setAttribute('alt', alt);
  img.setAttribute('decoding', 'async');
  return img;
}

/** Una hoja del CV recién convertida, para revisarla antes de subirla. Solo de este navegador. */
export function proofOf(image: Blob): HTMLImageElement {
  const img = document.createElement('img');
  const url = URL.createObjectURL(image);
  img.addEventListener('load', () => URL.revokeObjectURL(url), { once: true });
  img.setAttribute('src', url);
  img.setAttribute('alt', '');
  return img;
}

/** Descarga un texto como archivo. */
export function saveFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('download', name);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Copia de `HTTPS_URL` (`@myzum/shared`), que no se importa para no traerse zod al navegador.
 * Un test comprueba que son la misma.
 */
export const OUTSIDE =
  /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9](?::\d{1,5})?(?:[/?#][A-Za-z0-9\-._~:/?#@!$&()*+,;=%]*)?$/;

/** Único sitio que crea un enlace a otra web. Sin dirección válida, solo queda el texto. */
export function outside(url: string, text: string): HTMLElement {
  if (!OUTSIDE.test(url)) return h('span', {}, text);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('target', '_blank');
  a.setAttribute('rel', 'noopener noreferrer');
  a.append(text);
  return a;
}
