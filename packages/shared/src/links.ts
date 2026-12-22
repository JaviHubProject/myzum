import { z } from 'zod';
import { safeText } from './text.ts';

/**
 * URL externa (ADR 0026). Lista blanca: solo https, un dominio con punto, sin credenciales y
 * con los caracteres que admite una URL. Los dominios con acentos, en punycode.
 */
export const HTTPS_URL =
  /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9](?::\d{1,5})?(?:[/?#][A-Za-z0-9\-._~:/?#@!$&()*+,;=%]*)?$/;
export const httpsUrl = z.string().max(300).regex(HTTPS_URL, 'enlace: tiene que ser https://…');

/** Tipos de enlace. El texto visible lo pone la web según el tipo, nunca el dueño. */
export const PROJECT_LINKS = ['code', 'site', 'docs', 'video'] as const;
export const PAGE_LINKS = ['github', 'gitlab', 'linkedin', 'web', 'blog', 'cv'] as const;
export type ProjectLinkKind = (typeof PROJECT_LINKS)[number];
export type PageLinkKind = (typeof PAGE_LINKS)[number];

/**
 * Un enlace que se anuncia con el nombre de un servicio solo puede ir a ese servicio. En los
 * demás tipos la web enseña el dominio junto al texto.
 */
export const SERVICE_HOSTS: Partial<Record<PageLinkKind | ProjectLinkKind, RegExp>> = {
  github: /^https:\/\/github\.com(?:\/|$)/,
  gitlab: /^https:\/\/gitlab\.com(?:\/|$)/,
  linkedin: /^https:\/\/(?:[a-z]{2,3}\.)?linkedin\.com(?:\/|$)/,
};

interface Link {
  kind: PageLinkKind | ProjectLinkKind;
  url: string;
}
const oneOfEach = (links: readonly Link[]) =>
  new Set(links.map((l) => l.kind)).size === links.length;
const goesWhereItSays = (l: Link) => SERVICE_HOSTS[l.kind]?.test(l.url) ?? true;
const WRONG_HOST = 'enlace: la dirección no es de ese servicio';

export const projectLinks = z
  .array(z.strictObject({ kind: z.enum(PROJECT_LINKS), url: httpsUrl }))
  .max(PROJECT_LINKS.length)
  .refine(oneOfEach, 'enlaces: uno de cada tipo');
export const pageLinks = z
  .array(
    z.strictObject({ kind: z.enum(PAGE_LINKS), url: httpsUrl }).refine(goesWhereItSays, WRONG_HOST),
  )
  .max(PAGE_LINKS.length)
  .refine(oneOfEach, 'enlaces: uno de cada tipo');

/** Tecnologías del proyecto, en textos cortos. */
export const stack = z.array(safeText(24)).max(8);
