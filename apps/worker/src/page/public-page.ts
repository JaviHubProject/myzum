import { publicPage } from '@myzum/shared';
import type { LocalizedText, PageConfig, PublicPage } from '@myzum/shared';

/** Copia campo a campo: nunca se reutiliza un objeto de la config (ADR 0002). */
const text = (t: LocalizedText): LocalizedText =>
  t.en === undefined ? { es: t.es } : { es: t.es, en: t.en };

/**
 * Proyección pública de una página (ADR 0015): construye un objeto NUEVO solo con los
 * campos de la lista blanca y lo valida con el esquema estricto. Si no pasa, null.
 */
export function projectPublicPage(cfg: PageConfig): PublicPage | null {
  const { page } = cfg;
  const projects = cfg.projects
    .filter((p) => p.visibility === 'public')
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
    .map((p) => ({
      id: p.id,
      name: p.name,
      summary: text(p.summary),
      ...(p.links && { links: p.links.map((l) => ({ kind: l.kind, url: l.url })) }),
      ...(p.stack && { stack: [...p.stack] }),
      preset: p.preset,
      ...(p.rooms && {
        rooms: p.rooms.map((r) => ({ id: r.id, kind: r.kind, name: text(r.name) })),
      }),
      ...(p.agents && {
        agents: p.agents.map((a) => ({ id: a.id, role: a.role, name: a.name, room: a.room })),
      }),
    }));
  const result = publicPage.safeParse({
    // Hasta M5 (enlaces compartidos) el modo de toda visita es el de la config del dueño.
    mode: cfg.visitors.defaultMode,
    page: {
      slug: page.slug,
      displayName: page.displayName,
      title: text(page.title),
      ...(page.tagline && { tagline: text(page.tagline) }),
      ...(page.links && { links: page.links.map((l) => ({ kind: l.kind, url: l.url })) }),
      theme: {
        bgFrom: page.theme.bgFrom,
        bgTo: page.theme.bgTo,
        accent: page.theme.accent,
        font: page.theme.font,
      },
      defaultMode: cfg.visitors.defaultMode,
    },
    projects,
  });
  return result.success ? result.data : null;
}
