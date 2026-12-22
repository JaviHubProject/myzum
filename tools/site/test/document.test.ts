import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { documentOf, drawPages, hasPoppler, judge, readDocument } from '../src/document.ts';

const dir = mkdtempSync(join(tmpdir(), 'myzum-cv-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const copy = join(dir, 'copia.pdf');
const info = (over: Record<string, string> = {}) =>
  Object.entries({ Title: 'CV', JavaScript: 'no', Pages: '1', Encrypted: 'no', ...over })
    .map(([k, v]) => `${k}:     ${v}`)
    .join('\n');

/** Un PDF mínimo, con las tablas bien calculadas. */
function pdf(lines: string[], catalog = ''): Buffer {
  const text = lines.map((l, i) => `BT /F1 12 Tf 50 ${780 - i * 20} Td (${l}) Tj ET`).join('\n');
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R ${catalog} >>`,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const at = objects.map((o, i) => {
    const start = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return start;
  });
  const table = at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('');
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${table}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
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

  it.runIf(hasPoppler())('lo que se publica es una copia sin nada que no se vea', () => {
    // `pdfinfo` no ve este código, y el archivo lleva además un secreto que no se dibuja.
    const script = '/OpenAction << /S /JavaScript /JS (CANARY_JS) >> /CANARY_META (x)';
    const original = file('e.pdf', pdf(['Ada Demo'], script));
    expect(readFileSync(original, 'latin1')).toContain('CANARY_JS');
    const read = readDocument(original, copy);
    expect(read.ok && read.text).toContain('Ada Demo');
    const published = readFileSync(copy, 'latin1');
    expect(published.startsWith('%PDF-')).toBe(true);
    expect(published).not.toMatch(/JavaScript|CANARY|OpenAction/);
    const named = '/Names << /JavaScript << /Names [(a) << /S /JavaScript /JS (x) >>] >> >>';
    expect(readDocument(file('f.pdf', pdf(['x'], named)), copy)).toMatchObject({
      why: 'lleva código dentro',
    });
  });
});
