import { z } from 'zod';
import { localizedText, safeText } from './text.ts';

/** Año, o año y mes: `2022` o `2022-10`. Nunca un día: no hace falta y dice de más. */
export const cvDate = z
  .string()
  .regex(/^(?:19|20)\d{2}(?:-(?:0[1-9]|1[0-2]))?$/, 'fecha: AAAA o AAAA-MM');

/**
 * El CV que enseña el proyector del centro (ADR 0031). A propósito no hay campos para teléfono,
 * dirección, correo ni foto: lo ve cualquiera. Escritos dentro de un texto sí cabrían, y para eso
 * está `contactsIn`. Para contactar están los enlaces.
 */
export const cv = z.strictObject({
  /** En una línea: a qué te dedicas. */
  headline: localizedText(80).optional(),
  about: localizedText(800).optional(),
  experience: z
    .array(
      z.strictObject({
        role: localizedText(80),
        place: safeText(60),
        from: cvDate,
        /** Si falta, es donde estás ahora. */
        to: cvDate.optional(),
        text: localizedText(1200).optional(),
      }),
    )
    .max(8)
    .optional(),
  education: z
    .array(
      z.strictObject({ title: localizedText(100), place: safeText(60), year: cvDate.optional() }),
    )
    .max(6)
    .optional(),
  skills: z.array(safeText(40)).max(40).optional(),
});
export type Cv = z.infer<typeof cv>;

/** Páginas que puede tener el CV en PDF. */
export const CV_PAGES = 4;
/** El PDF del CV, si lo hay. Sus direcciones se deducen del slug: nunca las escribe nadie. */
export const cvFile = z.strictObject({ pages: z.number().int().min(1).max(CV_PAGES) });
export type CvFile = z.infer<typeof cvFile>;

/** Basta con el trozo de en medio, `a@dominio.co`: así no hay nada que repetir ni que lo frene. */
const EMAIL = /[^\s@]@[^\s@.]+\.[a-z]{2}/i;
/** Nueve cifras o más seguidas, con hasta tres espacios, puntos, guiones o paréntesis entre ellas. */
const PHONE = /(?:\d[\s.()-]{0,3}){8}\d/;

/**
 * Sitios del CV donde parece haber un correo o un teléfono, para avisar a su dueño antes de
 * publicar. Es una ayuda, no un filtro: ni los encuentra todos ni impide nada.
 */
export function contactsIn(value: unknown, path = 'cv'): string[] {
  if (typeof value === 'string') return EMAIL.test(value) || PHONE.test(value) ? [path] : [];
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => contactsIn(inner, `${path}.${key}`));
}

/** Dónde va una palabra en la página, en puntos desde la esquina de arriba a la izquierda. */
const point = z.number().min(-5000).max(5000);
const size = z.number().positive().max(5000);
export const cvWord = z.strictObject({
  text: z.string().min(1).max(500),
  x: point,
  y: point,
  width: size,
  height: size,
});
export type CvWord = z.infer<typeof cvWord>;
/** Una página del CV sin su imagen: cuánto mide y qué texto lleva. */
export const cvSheet = z.strictObject({
  width: size,
  height: size,
  words: z.array(cvWord).max(3000),
});
export type CvSheet = z.infer<typeof cvSheet>;
export const cvSheets = z.array(cvSheet).min(1).max(CV_PAGES);

/** Lo que puede pesar la imagen de una página: cabe en una fila de SQLite (2 MB). */
export const MAX_SHEET_BYTES = 1_000_000;
/** Y el texto de todas juntas. */
export const MAX_WORDS_BYTES = 400_000;
