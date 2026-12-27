import {
  cleanJpeg,
  CV_PAGES,
  cvSheets,
  jpegSize,
  MAX_SHEET_BYTES,
  MAX_WORDS_BYTES,
} from '@myzum/shared';
import type { CvSheet } from '@myzum/shared';
import type { Hono } from 'hono';
import type { Env } from '../app.ts';
import { ownerOf } from '../auth/routes.ts';
import { NO_STORE, notFound, PUBLIC_PAGE_CACHE } from '../base.ts';
import { pageIdBySlug, pageOfAccount } from '../db/index.ts';
import { pageStub } from '../page/page-stub.ts';

type App = Hono<{ Bindings: Env; Variables: { host: string } }>;

export const CV_PATH = '/api/my/cv';
/** Cuatro hojas, su texto y lo que ocupa el formulario. */
export const MAX_CV_BYTES = CV_PAGES * MAX_SHEET_BYTES + 512 * 1024;
/** Más grande que esto no hace falta para leer un A4 ampliado. */
const MAX_SIDE = 4000;

/**
 * El CV (ADR 0036). El navegador de su dueño convierte el PDF en imágenes y texto; aquí solo entran
 * imágenes JPEG y palabras con su sitio. El PDF que se descarga lo monta Myzum con eso.
 */
export function addCvRoutes(app: App): void {
  app.put(CV_PATH, async (c) => {
    const owner = await ownerOf(c);
    if (owner instanceof Response) return owner;
    const page = await pageOfAccount(c.env.DB, owner.accountId);
    const sheets = page && (await sheetsOf(c.req.raw));
    if (!sheets || !(await pageStub(c.env, page.id).setCv(sheets))) {
      return c.json({ error: 'invalid' }, 400, NO_STORE);
    }
    return c.json({ cvFile: { pages: sheets.length } }, 200, NO_STORE);
  });

  app.delete(CV_PATH, async (c) => {
    const owner = await ownerOf(c);
    if (owner instanceof Response) return owner;
    const page = await pageOfAccount(c.env.DB, owner.accountId);
    if (page) await pageStub(c.env, page.id).setCv(null);
    return c.json({ cvFile: null }, 200, NO_STORE);
  });

  // Las mismas direcciones que en el sitio personal.
  app.get('/cv/:slug/:file', async (c) => {
    const { slug, file } = c.req.param();
    const n = Number(/^([1-4])\.png$/.exec(file)?.[1]);
    const pdf = file === 'cv.pdf';
    const id = pdf || n ? await pageIdBySlug(c.env.DB, slug) : null;
    const body = id && (await pageStub(c.env, id).getCv(pdf ? 'pdf' : n));
    if (!body) return notFound(c);
    return c.body(body, 200, {
      ...PUBLIC_PAGE_CACHE,
      'Content-Type': pdf ? 'application/pdf' : 'image/jpeg',
      ...(pdf && { 'Content-Disposition': `attachment; filename="cv-${slug}.pdf"` }),
    });
  });
}

/** `null` si algo no es exactamente lo que manda nuestra web. */
async function sheetsOf(req: Request): Promise<{ sheet: CvSheet; jpeg: ArrayBuffer }[] | null> {
  const form = await req.formData().catch(() => null);
  const text = form?.get('sheets');
  if (!form || typeof text !== 'string' || text.length > MAX_WORDS_BYTES) return null;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const sheets = cvSheets.safeParse(json);
  if (!sheets.success) return null;
  const out: { sheet: CvSheet; jpeg: ArrayBuffer }[] = [];
  for (const [i, sheet] of sheets.data.entries()) {
    const file = form.get(`page-${i + 1}`);
    if (!(file instanceof File) || file.size > MAX_SHEET_BYTES) return null;
    // Se guarda una copia con solo la imagen: nada escondido detrás ni en los comentarios.
    const jpeg = cleanJpeg(new Uint8Array(await file.arrayBuffer()));
    const size = jpeg && jpegSize(jpeg);
    if (!size || Math.max(size.width, size.height) > MAX_SIDE) return null;
    out.push({ sheet, jpeg: jpeg.buffer });
  }
  return out;
}
