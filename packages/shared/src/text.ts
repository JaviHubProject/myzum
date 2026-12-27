import { z } from 'zod';

/**
 * Caracteres prohibidos en cualquier texto de usuario: controles C0/C1, invisibles de
 * anchura cero y marcas de dirección (bidi), que permiten ataques tipo Trojan Source o
 * suplantar visualmente un nombre.
 */
export const FORBIDDEN_CHARS =
  // Buscar controles es justo el objetivo de esta expresión.
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/u;

/** Normaliza a NFKC, recorta y valida longitud y caracteres. Se usa para TODO texto de usuario. */
export const safeText = (max: number, min = 1) =>
  z
    .string()
    .max(max * 4) // tope previo barato antes de normalizar entradas enormes
    .transform((s) => s.normalize('NFKC').trim())
    .pipe(
      z
        .string()
        .min(min)
        .max(max)
        .refine((s) => !FORBIDDEN_CHARS.test(s), {
          message: 'contiene caracteres de control, invisibles o de dirección',
        }),
    );

const EVERY_FORBIDDEN = new RegExp(FORBIDDEN_CHARS.source, 'gu');

/**
 * Primera línea de un texto ajeno (un mensaje de commit, una rama), lista para enseñar: normalizada,
 * sin caracteres prohibidos y recortada sin partir un emoji. Vacío si no queda nada.
 */
export const firstLine = (raw: string, max: number): string => {
  // Se corta antes de normalizar: el mensaje puede ser enorme.
  const [line = ''] = raw
    .slice(0, max * 8)
    .trimStart()
    .split(/[\r\n\u2028\u2029]/, 1);
  let out = '';
  for (const char of line.normalize('NFKC').replace(EVERY_FORBIDDEN, '').trim()) {
    if (out.length + char.length > max) break;
    out += char;
  }
  return out.trimEnd();
};

export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];

/** Texto traducible: español obligatorio, inglés opcional (se usa el español si falta). */
export const localizedText = (max: number) =>
  z.strictObject({ es: safeText(max), en: safeText(max).optional() });
export type LocalizedText = z.infer<ReturnType<typeof localizedText>>;

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'color #rrggbb');
