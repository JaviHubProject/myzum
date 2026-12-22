import { z } from 'zod';
import { localizedText, safeText } from './text.ts';

/** Año, o año y mes: `2022` o `2022-10`. Nunca un día: no hace falta y dice de más. */
export const cvDate = z
  .string()
  .regex(/^(?:19|20)\d{2}(?:-(?:0[1-9]|1[0-2]))?$/, 'fecha: AAAA o AAAA-MM');

/**
 * El CV que enseña el proyector del centro (ADR 0031). A propósito no hay dónde poner un teléfono,
 * una dirección, un correo ni una foto: lo ve cualquiera. Para contactar están los enlaces.
 */
export const cv = z.strictObject({
  /** En una línea: a qué te dedicas. */
  headline: localizedText(80).optional(),
  about: localizedText(400).optional(),
  experience: z
    .array(
      z.strictObject({
        role: localizedText(80),
        place: safeText(60),
        from: cvDate,
        /** Si falta, es donde estás ahora. */
        to: cvDate.optional(),
        text: localizedText(240).optional(),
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
  skills: z.array(safeText(30)).max(24).optional(),
});
export type Cv = z.infer<typeof cv>;
