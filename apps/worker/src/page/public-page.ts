import { publicPage } from '@myzum/shared';
import type { Cv, LocalizedText, PageConfig, PublicPage } from '@myzum/shared';

/** Copia campo a campo: nunca se reutiliza un objeto de la config (ADR 0002). */
const text = (t: LocalizedText): LocalizedText =>
  t.en === undefined ? { es: t.es } : { es: t.es, en: t.en };

/** El CV, también campo a campo: lo que no esté aquí no sale. */
const publicCv = (cv: Cv): Cv => ({
  ...(cv.headline && { headline: text(cv.headline) }),
  ...(cv.about && { about: text(cv.about) }),
  ...(cv.experience && {
    experience: cv.experience.map((e) => ({
      role: text(e.role),
      place: e.place,
      from: e.from,
      ...(e.to && { to: e.to }),
      ...(e.text && { text: text(e.text) }),
    })),
  }),
  ...(cv.education && {
    education: cv.education.map((e) => ({
      title: text(e.title),
      place: e.place,
      ...(e.year && { year: e.year }),
    })),
  }),
  ...(cv.skills && { skills: [...cv.skills] }),
});

/**
 * Un proyecto sale si es público y, cuando alguno de sus repos es privado, solo si el dueño lo ha
 * permitido a propósito (`privateOptIn`, T16). `visibility` vale "public" por defecto, así que
 * por sí sola no es una decisión.
 */
export const isPublished = (p: PageConfig['projects'][number]): boolean =>
  p.visibility === 'public' &&
  p.sources.every(
    (s) => s.connector === 'manual' || s.repoVisibility === 'public' || s.privateOptIn,
  );

/** Puede contar algo real: se publica y su dueño no ha elegido otra cosa para él (ADR 0046). */
export const tellsReal = (p: PageConfig['projects'][number]): boolean =>
  isPublished(p) && (p.shows ?? 'real') === 'real';

/**
 * Proyección pública de una página (ADR 0015): construye un objeto NUEVO solo con los
 * campos de la lista blanca y lo valida con el esquema estricto. Si no pasa, null.
 */
export function projectPublicPage(cfg: PageConfig): PublicPage | null {
  const { page } = cfg;
  const publicMode = cfg.visitors.defaultMode === 'sim' ? 'sim' : 'safe';
  const projects = cfg.projects
    .filter(isPublished)
    .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1))
    .map((p) => ({
      id: p.id,
      name: p.name,
      summary: text(p.summary),
      ...(p.links && { links: p.links.map((l) => ({ kind: l.kind, url: l.url })) }),
      ...(p.stack && { stack: [...p.stack] }),
      ...(p.tower && {
        tower: {
          ...(p.tower.shape && { shape: p.tower.shape }),
          ...(p.tower.color && { color: p.tower.color }),
          ...(p.tower.trim && { trim: p.tower.trim }),
          ...(p.tower.facade && { facade: p.tower.facade }),
          ...(p.tower.height && { height: p.tower.height }),
          ...(p.tower.extras && { extras: [...p.tower.extras] }),
        },
      }),
      preset: p.preset,
      ...(p.shows && { shows: p.shows }),
      ...(p.rooms && {
        rooms: p.rooms.map((r) => ({
          id: r.id,
          kind: r.kind,
          name: text(r.name),
          ...(r.items && {
            items: r.items.map((i) => ({ kind: i.kind, x: i.x, z: i.z, rot: i.rot })),
          }),
        })),
      }),
      ...(p.agents && {
        agents: p.agents.map((a) => ({
          id: a.id,
          role: a.role,
          name: a.name,
          room: a.room,
          ...(a.look && { look: a.look }),
        })),
      }),
    }));
  const result = publicPage.safeParse({
    // Sin código, la ciudad animada con cosas inventadas o en calma (ADR 0035). Nunca "completo": lo
    // que esta respuesta permite ver no lleva ningún evento.
    mode: publicMode,
    page: {
      slug: page.slug,
      displayName: page.displayName,
      title: text(page.title),
      ...(page.tagline && { tagline: text(page.tagline) }),
      ...(page.links && { links: page.links.map((l) => ({ kind: l.kind, url: l.url })) }),
      ...(page.cv && { cv: publicCv(page.cv) }),
      theme: {
        bgFrom: page.theme.bgFrom,
        bgTo: page.theme.bgTo,
        accent: page.theme.accent,
        font: page.theme.font,
        ...(page.theme.time && { time: page.theme.time }),
      },
      defaultMode: publicMode,
    },
    projects,
  });
  return result.success ? result.data : null;
}
