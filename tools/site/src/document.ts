/** El CV en PDF que acompaña a una página: `local/<nombre>.cv.pdf` junto a su `.myzum.yaml`. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CV_PAGES, contactsIn, flatPdf } from '@myzum/shared';
import type { CvWord, PdfPage } from '@myzum/shared';

export const MAX_PDF_BYTES = 3 * 1024 * 1024;

export type Document =
  { ok: true; pages: number; contacts: boolean; text: string } | { ok: false; why: string };

export const documentOf = (yaml: string): string => yaml.replace(/\.myzum\.ya?ml$/, '.cv.pdf');

/**
 * Herramientas de Poppler, las de cualquier Linux: leer un PDF es difícil y arriesgado, y así no
 * entra un analizador más en las dependencias. Sin shell: la ruta nunca se interpreta.
 */
function poppler(tool: 'pdfinfo' | 'pdftotext' | 'pdftoppm', args: string[]): string | null {
  const run = spawnSync(tool, args, { encoding: 'utf8', timeout: 60_000, maxBuffer: 8 << 20 });
  return run.status === 0 ? run.stdout : null;
}
export const hasPoppler = (): boolean => spawnSync('pdftoppm', ['-v']).status === 0;

/** Lo que dice `pdfinfo`, y si con eso se puede publicar. */
export function judge(info: string): { pages: number } | { why: string } {
  const field = (name: string) => new RegExp(`^${name}:\\s*(.*)$`, 'm').exec(info)?.[1]?.trim();
  const pages = Number(field('Pages'));
  if (!Number.isInteger(pages) || pages < 1) return { why: 'no se puede leer' };
  if (pages > CV_PAGES) return { why: `tiene ${pages} páginas; el máximo es ${CV_PAGES}` };
  // Quien lo descargue no tiene por qué ejecutar nada nuestro.
  if (field('JavaScript') !== 'no') return { why: 'lleva código dentro' };
  if (field('Encrypted') !== 'no') return { why: 'está protegido con contraseña' };
  return { pages };
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' };

/** Lo que da `pdftotext -bbox`: el tamaño de cada página y dónde va cada palabra. */
export function wordsOf(html: string): Omit<PdfPage, 'jpeg'>[] {
  return html
    .split('<page ')
    .slice(1)
    .map((page) => {
      const [, width, height] = /^width="([\d.]+)" height="([\d.]+)"/.exec(page) ?? [];
      const words: CvWord[] = [];
      for (const m of page.matchAll(
        /<word xMin="([-\d.]+)" yMin="([-\d.]+)" xMax="([-\d.]+)" yMax="([-\d.]+)">([^<]*)</g,
      )) {
        const [x = 0, y = 0, right = 0, bottom = 0] = m.slice(1, 5).map(Number);
        const text = (m[5] ?? '').replace(
          /&(lt|gt|quot|apos|amp);/g,
          (_, e: string) => ENTITIES[e] ?? '',
        );
        if (text && right > x && bottom > y) {
          words.push({ text, x, y, width: right - x, height: bottom - y });
        }
      }
      return { width: Number(width), height: Number(height), words };
    });
}

/**
 * Lee el PDF y deja en `copy` lo que se va a publicar: una foto de cada página y, debajo, el texto,
 * para que se pueda buscar y copiar. Nada más pasa del original: ni código, ni adjuntos, ni
 * metadatos, ni fotos con su ubicación o su parte recortada, ni versiones anteriores.
 *
 * El texto puede traer algo tapado en la página, así que se devuelve entero, leído de la copia, para
 * enseñárselo a su dueño antes de publicar.
 */
export function readDocument(path: string, copy: string): Document {
  // Se lee una sola vez: lo que se comprueba y lo que se publica son los mismos bytes.
  const bytes = readFileSync(path);
  if (bytes.length > MAX_PDF_BYTES) return { ok: false, why: 'pesa más de 3 MB' };
  if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') {
    return { ok: false, why: 'no es un PDF' };
  }
  if (!hasPoppler()) {
    return { ok: false, why: 'falta Poppler: `apt install poppler-utils`, como root' };
  }
  // Fuera de la web: el original no debe quedar nunca donde se publica.
  const dir = mkdtempSync(join(tmpdir(), 'myzum-cv-'));
  try {
    const original = join(dir, 'original.pdf');
    writeFileSync(original, bytes, { mode: 0o600 });
    return flatten(original, copy, dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function flatten(original: string, copy: string, dir: string): Document {
  const verdict = judge(poppler('pdfinfo', [original]) ?? '');
  if ('why' in verdict) return { ok: false, why: verdict.why };
  // Sin texto legible no se sabe qué se publica: se para, no se supone que está vacío.
  const boxes = poppler('pdftotext', ['-bbox', '-cropbox', original, '-']);
  const layout = boxes === null ? [] : wordsOf(boxes);
  if (layout.length !== verdict.pages) return { ok: false, why: 'no se puede leer su texto' };
  const pages: PdfPage[] = [];
  for (const [i, page] of layout.entries()) {
    const target = join(dir, String(i + 1));
    const drawn = draw(original, i + 1, ['-jpeg', '-jpegopt', 'quality=90'], 1654, target);
    if (!drawn) return { ok: false, why: 'no se puede copiar' };
    pages.push({ ...page, jpeg: readFileSync(`${target}.jpg`) });
  }
  writeFileSync(copy, flatPdf(pages));
  const text = poppler('pdftotext', ['-layout', copy, '-']);
  if (text === null) return { ok: false, why: 'no se puede leer su texto' };
  const contacts = text.split('\n').some((line) => contactsIn(line).length > 0);
  return { ok: true, pages: verdict.pages, contacts, text };
}

function draw(path: string, page: number, format: string[], width: number, to: string): boolean {
  const n = String(page);
  const size = ['-cropbox', '-scale-to-x', String(width), '-scale-to-y', '-1'];
  return (
    poppler('pdftoppm', [...format, '-singlefile', '-f', n, '-l', n, ...size, path, to]) !== null
  );
}

/** Pinta cada página como imagen: es lo que enseña el proyector. Devuelve si ha podido. */
export function drawPages(path: string, pages: number, out: (page: number) => string): boolean {
  for (let page = 1; page <= pages; page++) {
    // 1240 px de ancho: un A4 que se lee ampliado y sigue pesando poco.
    const drawn = draw(path, page, ['-png'], 1240, out(page).replace(/\.png$/, ''));
    if (!drawn || !existsSync(out(page))) return false;
  }
  return true;
}
