import { CV_PAGES, contactsIn, cvSheets, MAX_SHEET_BYTES } from '@myzum/shared';
import type { CvSheet, CvWord } from '@myzum/shared';
import { getDocument, VerbosityLevel } from 'pdfjs-dist';
import type { PDFPageProxy } from 'pdfjs-dist';
// Sin un hilo aparte: crear un `Worker` por su dirección lo prohíbe la CSP (Trusted Types, ADR 0010).
// Al importarlo, pdf.js lo encuentra ya cargado y lo usa aquí mismo.
import 'pdfjs-dist/build/pdf.worker.mjs';

/**
 * Convierte el PDF del CV en lo único que se publica: una imagen de cada página y el texto que se lee,
 * con su sitio (ADR 0036). Todo pasa en el navegador de su dueño: el archivo original no sale de su
 * equipo, y con él se quedan el código, los adjuntos y los metadatos que lleve.
 */
export const MAX_PDF_BYTES = 3 * 1024 * 1024;
/** Un A4 que se lee ampliado y sigue pesando poco. */
const WIDTH = 1654;

export type PdfProblem = 'big' | 'locked' | 'long' | 'unreadable';
export interface ReadPdf {
  sheets: CvSheet[];
  images: Blob[];
  /** Lo que se podrá copiar, línea a línea: puede traer algo tapado en la página. */
  text: string[];
  contacts: boolean;
}

export async function readPdf(file: Blob): Promise<ReadPdf | PdfProblem> {
  if (file.size > MAX_PDF_BYTES) return 'big';
  const task = getDocument({
    data: await file.arrayBuffer(),
    verbosity: VerbosityLevel.ERRORS,
    // Ni formularios dinámicos ni código: solo se quiere ver la página.
    enableXfa: false,
    stopAtErrors: false,
    // Un archivo hecho para bloquear la pestaña se queda sin su imagen gigante.
    maxImageSize: 50_000_000,
    canvasMaxAreaInBytes: 100_000_000,
    // Las letras se dibujan como trazos: sus fuentes no se cargan en la página.
    disableFontFace: true,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > CV_PAGES) return 'long';
    const out: ReadPdf = { sheets: [], images: [], text: [], contacts: false };
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const { sheet, lines } = await wordsOf(page);
      const image = await draw(page);
      if (!image) return 'unreadable';
      out.sheets.push(sheet);
      out.images.push(image);
      out.text.push(...lines);
    }
    out.contacts = out.text.some((line) => contactsIn(line).length > 0);
    return cvSheets.safeParse(out.sheets).success ? out : 'unreadable';
  } catch (error) {
    return error instanceof Error && error.name === 'PasswordException' ? 'locked' : 'unreadable';
  } finally {
    await task.destroy();
  }
}

async function wordsOf(page: PDFPageProxy): Promise<{ sheet: CvSheet; lines: string[] }> {
  const view = page.getViewport({ scale: 1 });
  const words: CvWord[] = [];
  const lines: string[] = [];
  let line = '';
  const { items } = await page.getTextContent();
  for (const item of items) {
    if (!('str' in item)) continue;
    line += item.str;
    if (item.hasEOL) {
      lines.push(line);
      line = '';
    }
    const [, , c = 0, d = 0, e = 0, f = 0] = item.transform as number[];
    const [x = 0, base = 0] = view.convertToViewportPoint(e, f);
    const height = Math.hypot(c, d);
    const text = item.str.trim();
    if (!text || height <= 0 || item.width <= 0) continue;
    words.push({ text: text.slice(0, 500), x, y: base - height * 0.8, width: item.width, height });
  }
  lines.push(line);
  return {
    sheet: { width: view.width, height: view.height, words },
    lines: lines.map((l) => l.trim()).filter(Boolean),
  };
}

/** `null` si no se puede pintar o ni con menos calidad cabe. */
async function draw(page: PDFPageProxy): Promise<Blob | null> {
  const view = page.getViewport({ scale: WIDTH / page.getViewport({ scale: 1 }).width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(view.width);
  canvas.height = Math.min(Math.round(view.height), 4000);
  await page.render({ canvas, viewport: view, background: '#ffffff' }).promise;
  for (const quality of [0.88, 0.75, 0.6, 0.4]) {
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, 'image/jpeg', quality),
    );
    if (!blob) return null;
    if (blob.size <= MAX_SHEET_BYTES) return blob;
  }
  return null;
}
