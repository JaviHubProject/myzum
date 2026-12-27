/** Un PDF mínimo hecho solo de imágenes, con el texto debajo para poder buscarlo y copiarlo. */

import type { CvSheet } from './cv.ts';

/** Una página: su imagen y dónde va cada palabra. */
export interface PdfPage extends CvSheet {
  jpeg: Uint8Array;
}

/** Las que WinAnsi pone entre 0x80 y 0x9f; las demás coinciden con Latin-1. */
const WIN_ANSI = new Map(
  [...'€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ'].map((char, i) => [char, 0x80 + i] as const),
);

/** Texto como cadena hexadecimal: nada de lo que traiga puede salirse de ella. */
function hex(text: string): string {
  return [...text.normalize('NFC')]
    .map((char) => {
      const code = char.codePointAt(0) ?? 0;
      const byte = (code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff);
      return (byte ? code : (WIN_ANSI.get(char) ?? 0x3f)).toString(16).padStart(2, '0');
    })
    .join('');
}

/** Ancho y alto de un JPEG, de su cabecera SOF. */
export function jpegSize(jpeg: Uint8Array): { width: number; height: number } | null {
  if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return null;
  const view = new DataView(jpeg.buffer, jpeg.byteOffset, jpeg.byteLength);
  let at = 2;
  while (at + 9 < jpeg.length && jpeg[at] === 0xff) {
    const marker = jpeg[at + 1] ?? 0;
    if (marker >= 0xc0 && marker <= 0xc2) {
      return { height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
    }
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}

/** Todo lo que se escribe es ASCII: el texto del CV va en hexadecimal. */
const bytes = (text: string): Uint8Array => Uint8Array.from(text, (c) => c.charCodeAt(0));
function join(parts: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

export function flatPdf(pages: readonly PdfPage[]): Uint8Array<ArrayBuffer> {
  const objects: Uint8Array[] = [];
  const add = (...parts: (string | Uint8Array)[]): number =>
    objects.push(join(parts.map((p) => (typeof p === 'string' ? bytes(p) : p))));
  const n = (value: number): string => value.toFixed(2);

  const kids = pages.map((_, i) => 4 + i * 3);
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add(`<< /Type /Pages /Count ${pages.length} /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] >>`);
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>');
  for (const { width, height, jpeg, words } of pages) {
    const size = jpegSize(jpeg);
    if (!size) throw new Error('flatPdf(): imagen no válida');
    const self = objects.length + 1;
    // Courier mide siempre 0,6 por letra: con `Tz`, cada palabra ocupa justo lo que en la imagen.
    const text = words.map((word) => {
      const wide = (100 * word.width) / (0.6 * word.height * [...word.text].length);
      const base = height - word.y - word.height * 0.8;
      return `/F ${n(word.height)} Tf ${n(wide)} Tz 1 0 0 1 ${n(word.x)} ${n(base)} Tm <${hex(word.text)}> Tj`;
    });
    // `3 Tr`: texto que no se pinta, como el de un documento escaneado.
    const draw = `q ${n(width)} 0 0 ${n(height)} 0 0 cm /I Do Q\nBT 3 Tr\n${text.join('\n')}\nET`;
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(width)} ${n(height)}] /Contents ${self + 1} 0 R`,
      ` /Resources << /Font << /F 3 0 R >> /XObject << /I ${self + 2} 0 R >> >> >>`,
    );
    add(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    add(
      `<< /Type /XObject /Subtype /Image /Width ${size.width} /Height ${size.height}`,
      ` /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      jpeg,
      '\nendstream',
    );
  }

  const out: Uint8Array[] = [bytes('%PDF-1.4\n')];
  let at = out[0]?.length ?? 0;
  const table = objects.map((body, i) => {
    const chunk = join([bytes(`${i + 1} 0 obj\n`), body, bytes('\nendobj\n')]);
    const start = at;
    out.push(chunk);
    at += chunk.length;
    return `${String(start).padStart(10, '0')} 00000 n \n`;
  });
  const count = objects.length + 1;
  out.push(
    bytes(
      `xref\n0 ${count}\n0000000000 65535 f \n${table.join('')}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`,
    ),
  );
  return join(out);
}
