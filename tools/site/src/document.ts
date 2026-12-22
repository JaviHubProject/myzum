/** El CV en PDF que acompaña a una página: `local/<nombre>.cv.pdf` junto a su `.myzum.yaml`. */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { CV_PAGES, contactsIn } from '@myzum/shared';

export const MAX_PDF_BYTES = 3 * 1024 * 1024;

export type Document =
  { ok: true; pages: number; contacts: boolean; text: string } | { ok: false; why: string };

export const documentOf = (yaml: string): string => yaml.replace(/\.myzum\.ya?ml$/, '.cv.pdf');

/**
 * Herramientas de Poppler, las de cualquier Linux: leer un PDF es difícil y arriesgado, y así no
 * entra un analizador más en las dependencias. Sin shell: la ruta nunca se interpreta.
 */
function poppler(
  tool: 'pdfinfo' | 'pdftocairo' | 'pdftotext' | 'pdftoppm',
  args: string[],
): string | null {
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

/**
 * Lee el PDF y deja en `copy` lo que se va a publicar: el mismo documento, dibujado de nuevo. Así no
 * sale nada que no se vea: ni código, ni archivos adjuntos, ni metadatos, ni textos borrados que
 * siguen dentro de una versión anterior. `pdfinfo` no ve todo el código; redibujar lo quita siempre.
 */
export function readDocument(path: string, copy: string): Document {
  if (statSync(path).size > MAX_PDF_BYTES) return { ok: false, why: 'pesa más de 3 MB' };
  if (readFileSync(path).subarray(0, 5).toString('latin1') !== '%PDF-') {
    return { ok: false, why: 'no es un PDF' };
  }
  if (!hasPoppler()) {
    return { ok: false, why: 'falta Poppler: `apt install poppler-utils`, como root' };
  }
  const verdict = judge(poppler('pdfinfo', [path]) ?? '');
  if ('why' in verdict) return { ok: false, why: verdict.why };
  if (poppler('pdftocairo', ['-pdf', path, copy]) === null) {
    return { ok: false, why: 'no se puede copiar' };
  }
  const text = poppler('pdftotext', ['-layout', copy, '-']) ?? '';
  const contacts = text.split('\n').some((line) => contactsIn(line).length > 0);
  return { ok: true, pages: verdict.pages, contacts, text };
}

/** Pinta cada página como imagen: es lo que enseña el proyector. Devuelve si ha podido. */
export function drawPages(path: string, pages: number, out: (page: number) => string): boolean {
  for (let page = 1; page <= pages; page++) {
    const n = String(page);
    // 1240 px de ancho: un A4 que se lee ampliado y sigue pesando poco.
    const size = ['-scale-to-x', '1240', '-scale-to-y', '-1'];
    const target = out(page).replace(/\.png$/, '');
    const args = ['-png', '-singlefile', '-f', n, '-l', n, ...size, path, target];
    if (poppler('pdftoppm', args) === null || !existsSync(out(page))) return false;
  }
  return true;
}
