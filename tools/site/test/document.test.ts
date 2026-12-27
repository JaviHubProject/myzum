import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  documentOf,
  drawPages,
  hasPoppler,
  judge,
  readDocument,
  wordsOf,
} from '../src/document.ts';
import { flatPdf, jpegSize } from '@myzum/shared';

const dir = mkdtempSync(join(tmpdir(), 'myzum-cv-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const copy = join(dir, 'copia.pdf');
const info = (over: Record<string, string> = {}) =>
  Object.entries({ Title: 'CV', JavaScript: 'no', Pages: '1', Encrypted: 'no', ...over })
    .map(([k, v]) => `${k}:     ${v}`)
    .join('\n');

/** El JPEG de 8 × 8 más corto que se puede escribir: basta con su cabecera. */
const jpeg = Buffer.from(
  'ffd8ffe000104a46494600010100000100010000ffc0000b080008000803011100ffd9',
  'hex',
);

/** Un PDF mínimo, con las tablas bien calculadas. */
function pdf(lines: string[], catalog = '', { draw = '', page = '', info = '' } = {}): Buffer {
  const said = lines.map((l, i) => `BT /F1 12 Tf 50 ${780 - i * 20} Td (${l}) Tj ET`).join('\n');
  const text = `${said}\n${draw}`;
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R ${catalog} >>`,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> ${page} >>`,
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< ${info} >>`,
  ];
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => {
    const start = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return start;
  });
  const table = at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  const xref = out.length;
  out += `xref\n0 7\n0000000000 65535 f \n${table}trailer\n<< /Size 7 /Info 6 0 R /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}
const file = (name: string, body: Buffer | string) => {
  const path = join(dir, name);
  writeFileSync(path, body);
  return path;
};

describe('CV en PDF', () => {
  it('es el archivo de al lado, con el mismo nombre', () => {
    expect(documentOf('/x/ada.myzum.yaml')).toBe('/x/ada.cv.pdf');
    expect(documentOf('/x/ada.txt')).toBe('/x/ada.txt');
  });

  it('solo pasa uno corto, sin código y sin contraseña', () => {
    expect(judge(info())).toEqual({ pages: 1 });
    expect(judge(info({ Pages: '4' }))).toEqual({ pages: 4 });
    for (const bad of [
      { Pages: '5' },
      { Pages: '0' },
      { Pages: 'x' },
      { JavaScript: 'yes' },
      { Encrypted: 'yes (print:yes)' },
    ]) {
      expect(judge(info(bad)), JSON.stringify(bad)).toHaveProperty('why');
    }
    // Un título que imita otro campo no engaña, y lo que no se puede leer no pasa.
    expect(judge(info({ Title: 'x JavaScript: no', JavaScript: 'yes' }))).toHaveProperty('why');
    expect(judge('')).toHaveProperty('why');
  });

  it('lo que no es un PDF, o pesa demasiado, se rechaza antes de abrirlo', () => {
    expect(readDocument(file('a.pdf', '<html>'), copy)).toMatchObject({ why: 'no es un PDF' });
    const big = Buffer.concat([Buffer.from('%PDF-1.4'), Buffer.alloc(3 * 1024 * 1024)]);
    expect(readDocument(file('b.pdf', big), copy)).toMatchObject({ why: 'pesa más de 3 MB' });
  });

  it.runIf(hasPoppler())('de verdad: lee, avisa de los datos de contacto y pinta la página', () => {
    const open = file('c.pdf', pdf(['Ada Demo', 'ada@example.com', '+34 600 123 456']));
    expect(readDocument(open, copy)).toMatchObject({ ok: true, pages: 1, contacts: true });
    const quiet = file('d.pdf', pdf(['Ada Demo', '2019 - 2022', 'ISO 27001']));
    expect(readDocument(quiet, copy)).toMatchObject({ ok: true, pages: 1, contacts: false });
    const png = (n: number) => join(dir, `d-${n}.png`);
    expect(drawPages(quiet, 1, png)).toBe(true);
    expect(readFileSync(png(1)).subarray(1, 4).toString()).toBe('PNG');
  });

  it('la copia son imágenes con el texto debajo, y el texto no puede escaparse', () => {
    expect(jpegSize(jpeg)).toEqual({ width: 8, height: 8 });
    expect(jpegSize(Buffer.from('nada'))).toBeNull();
    const word = { text: ') Tj ET /JS (ñ€😀', x: 1, y: 2, width: 30, height: 10 };
    const made = flatPdf([{ width: 100, height: 200, jpeg, words: [word] }]);
    const out = Buffer.from(made).toString('latin1');
    expect(out).toContain('<2920546a204554202f4a532028f1803f> Tj');
    expect(out).not.toContain('/JS');
    // La tabla dice dónde empieza cada objeto, y es verdad.
    const starts = [...out.matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
    expect(starts).toHaveLength(6);
    starts.forEach((at, i) => expect(out.slice(at)).toMatch(new RegExp(`^${i + 1} 0 obj`)));
  });

  it('lee dónde va cada palabra', () => {
    const html =
      '<page width="595.0" height="842.0">\n<word xMin="1.5" yMin="2" xMax="11.5" yMax="12">A&amp;lt;B</word>\n<word xMin="5" yMin="2" xMax="5" yMax="12">x</word></page>';
    expect(wordsOf(html)).toEqual([
      { width: 595, height: 842, words: [{ text: 'A&lt;B', x: 1.5, y: 2, width: 10, height: 10 }] },
    ]);
    expect(wordsOf('')).toEqual([]);
  });

  const poppler = it.runIf(hasPoppler());

  poppler('del original no pasa nada más: ni código, ni datos del archivo', () => {
    // `pdfinfo` no ve este código.
    const script = '/OpenAction << /S /JavaScript /JS (CANARY_JS) >> /CANARY_META (x)';
    const info = '/Author (CANARY_AUTHOR) /Title (CANARY_TITLE)';
    const original = file('e.pdf', pdf(['Ada Demo'], script, { info }));
    expect(readFileSync(original, 'latin1')).toMatch(/CANARY_JS[^]*CANARY_AUTHOR/);
    const read = readDocument(original, copy);
    expect(read.ok && read.text).toContain('Ada Demo');
    // Aquí nada va comprimido salvo la imagen: lo que haya, se ve.
    const published = readFileSync(copy, 'latin1');
    expect(published).not.toMatch(/JavaScript|CANARY|OpenAction|\/Info|Exif/);
    expect(new Set(published.match(/\/Type \/\w+/g))).toEqual(
      new Set(['/Type /Catalog', '/Type /Pages', '/Type /Font', '/Type /Page', '/Type /XObject']),
    );
    const named = '/Names << /JavaScript << /Names [(a) << /S /JavaScript /JS (x) >>] >> >>';
    expect(readDocument(file('f.pdf', pdf(['x'], named)), copy)).toMatchObject({
      why: 'lleva código dentro',
    });
  });

  poppler('el texto tapado se enseña a su dueño, y el recortado no pasa', () => {
    // Un rectángulo negro encima de la segunda línea.
    const covered = pdf(['Ada Demo', '600 123 456'], '', { draw: '0 g 40 750 300 22 re f' });
    const read = readDocument(file('g.pdf', covered), copy);
    expect(read).toMatchObject({ ok: true, contacts: true });
    expect(read.ok && read.text).toContain('600 123 456');
    // La página recortada por encima de esa línea: ni en el texto ni en el tamaño.
    const page = '/CropBox [0 770 595 842]';
    const cropped = readDocument(
      file('h.pdf', pdf(['Ada Demo', '600 123 456'], '', { page })),
      copy,
    );
    expect(cropped).toMatchObject({ ok: true, contacts: false });
    expect(cropped.ok && cropped.text.trim()).toBe('Ada Demo');
    expect(readFileSync(copy, 'latin1')).toContain('/MediaBox [0 0 595.00 72.00]');
  });

  poppler('sin texto se dice, no se da por bueno', () => {
    const read = readDocument(file('i.pdf', pdf([])), copy);
    expect(read.ok && read.text.trim()).toBe('');
  });
});
