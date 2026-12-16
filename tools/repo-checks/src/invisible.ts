/**
 * Defensa contra Trojan Source (CVE-2021-42574) y homógrafos invisibles: los controles
 * bidi reordenan visualmente el código y los caracteres de anchura cero lo esconden, de
 * modo que lo que se revisa en un PR no es lo que se ejecuta. En el repo solo se
 * admiten como escapes (`\u202E`), nunca como caracteres literales.
 */

/**
 * - U+200B–U+200D: anchura cero (espacio, non-joiner, joiner)
 * - U+200E–U+200F: marcas de dirección LRM/RLM
 * - U+202A–U+202E: incrustaciones y anulaciones bidi (LRE, RLE, PDF, LRO, RLO)
 * - U+2060: word joiner · U+2066–U+2069: aislamientos bidi (LRI, RLI, FSI, PDI)
 * - U+FEFF: BOM / espacio de anchura cero sin salto
 */
export const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/gu;

export interface InvisibleHit {
  line: number;
  column: number;
  codepoint: string;
}

export function findInvisible(text: string): InvisibleHit[] {
  const hits: InvisibleHit[] = [];
  text.split('\n').forEach((lineText, i) => {
    for (const match of lineText.matchAll(INVISIBLE_RE)) {
      const cp = match[0].codePointAt(0) ?? 0;
      hits.push({
        line: i + 1,
        column: (match.index ?? 0) + 1,
        codepoint: `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`,
      });
    }
  });
  return hits;
}

/** Archivos que no se analizan: binarios por extensión. */
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|glb|gltf|bin|zip|woff2?|ttf|otf|pdf|wasm)$/i;

export function isProbablyText(path: string, bytes: Uint8Array): boolean {
  if (BINARY_EXT.test(path)) return false;
  return !bytes.subarray(0, 8000).includes(0);
}
