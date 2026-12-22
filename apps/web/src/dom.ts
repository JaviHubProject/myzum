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
