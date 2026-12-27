import { parsePageConfig } from '@myzum/shared';
import type { LocalizedText, PublicPage } from '@myzum/shared';
import { projectPublicPage } from '../../../apps/worker/src/page/public-page.ts';
import { loadConfig } from '../../dev-seed/src/seed.ts';

export type Built =
  { ok: true; page: PublicPage; hidden: number } | { ok: false; issues: string[] };

/**
 * De un `*.myzum.yaml` a lo que verá quien visite, con la misma proyección de lista blanca que
 * usa el servidor (ADR 0002 y 0015). Nada más sale de aquí.
 */
export function buildPage(yaml: string): Built {
  const loaded = loadConfig(yaml);
  if (!loaded.ok) return loaded;
  const config = parsePageConfig(JSON.parse(loaded.json));
  const page = config.success ? projectPublicPage(config.data) : null;
  if (!config.success || !page) return { ok: false, issues: ['la página no se puede publicar'] };
  return { ok: true, page, hidden: config.data.projects.length - page.projects.length };
}

/** Sin caracteres de control: el texto viene de un archivo y va a la terminal. */
export const printable = (line: string): string => line.replace(/\p{C}/gu, '');

const both = (t: LocalizedText) => (t.en === undefined ? t.es : `${t.es} / ${t.en}`);

/** Todo lo que se va a leer en internet, para enseñarlo antes de preguntar (T45). */
export function publicText({ page, projects }: PublicPage): string[] {
  const { cv } = page;
  return [
    `${page.displayName}: ${both(page.title)}`,
    ...(page.tagline ? [both(page.tagline)] : []),
    ...(page.links ?? []).map((l) => l.url),
    ...(cv ? ['CV:'] : []),
    ...(cv?.headline ? [`  ${both(cv.headline)}`] : []),
    ...(cv?.about ? [`  ${both(cv.about)}`] : []),
    ...(cv?.experience ?? []).flatMap((e) => [
      `  · ${both(e.role)}, ${e.place}, ${e.from} a ${e.to ?? 'hoy'}`,
      ...(e.text ? [`      ${both(e.text)}`] : []),
    ]),
    ...(cv?.education ?? []).map(
      (e) => `  · ${both(e.title)}, ${e.place}${e.year ? `, ${e.year}` : ''}`,
    ),
    ...(cv?.skills?.length ? [`  ${cv.skills.join(', ')}`] : []),
    ...projects.flatMap((p) => [
      `· ${p.name}: ${both(p.summary)}`,
      ...(p.links ?? []).map((l) => `    ${l.url}`),
    ]),
  ];
}

/** Dirección que imprime Wrangler al desplegar en `*.workers.dev`, o null. */
export function hostFrom(output: string): string | null {
  return /https:\/\/([a-z0-9-]+\.[a-z0-9-]+\.workers\.dev)\b/.exec(output)?.[1] ?? null;
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ENTITIES[c] ?? '');

const TITLE = '<title>Cargando…</title>';

/**
 * Título y descripción de una página dentro de su HTML, para que el enlace se vea bien al
 * compartirlo: quien genera la vista previa no ejecuta JavaScript. Es el único sitio de Myzum
 * donde un texto del dueño entra en HTML, y entra escapado.
 */
export function withPreview(html: string, { page }: PublicPage): string {
  if (!html.includes(TITLE)) throw new Error('el HTML compilado no tiene el título esperado');
  // Quien recibe el enlace por correo o en una red ve de quién es antes de abrirlo.
  const name = page.displayName;
  const heading = page.title.es.includes(name) ? page.title.es : `${name}: ${page.title.es}`;
  const [title, about] = [heading, page.tagline?.es ?? name].map(escapeHtml);
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${about}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${about}" />`,
  ];
  return html.replace(TITLE, () => tags.join('\n    '));
}
