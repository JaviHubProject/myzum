import { z } from 'zod';
import { pageSlug } from './ids.ts';

/** Una ciudad en Explorar (ADR 0037): lo que su dueño ya enseña en ella, y nada más. */
export const neighbour = z.strictObject({
  slug: pageSlug,
  name: z.string().max(60),
  title: z.string().max(80),
});
export type Neighbour = z.infer<typeof neighbour>;
export const MAX_NEIGHBOURS = 60;

/** Motivos para denunciar una página. Lista cerrada: no hay texto libre que moderar también. */
export const REPORT_REASONS = [
  'impersonation',
  'personal',
  'offensive',
  'illegal',
  'spam',
] as const;
export const reportReason = z.enum(REPORT_REASONS);
export type ReportReason = z.infer<typeof reportReason>;
export const reportRequest = z.strictObject({ reason: reportReason });

/** Lo que ve quien modera. */
export interface Reported extends Neighbour {
  blocked: boolean;
  /** Para moderar justo esta, aunque la dirección cambie de manos. */
  mark: string;
  reasons: Partial<Record<ReportReason, number>>;
}
