import { MAX_BEAT_BYTES, MAX_PLAN_BYTES } from '@myzum/shared';
import type { PublicPage } from '@myzum/shared';
import { addAuthRoutes } from './auth/routes.ts';
import { createBase, notFound, PUBLIC_PAGE_CACHE, shell } from './base.ts';
import type { BaseEnv } from './base.ts';
import { addNeighbourRoutes } from './neighbours/routes.ts';
import { limited } from './security/limits.ts';
import type { LimitEnv } from './security/limits.ts';
import { addCrewRoutes, CREW_PATH, LINK_PATH, PLAN_PATH } from './crew/routes.ts';
import { pageIdBySlug } from './db/index.ts';
import { addGithubRoutes, MAX_WEBHOOK_BYTES, WEBHOOK_PATH } from './github/routes.ts';
import { addLiveRoutes } from './live/routes.ts';
import { addCvRoutes, CV_PATH, MAX_CV_BYTES } from './owner/cv.ts';
import { addOwnerRoutes } from './owner/routes.ts';
import { pageStub } from './page/page-stub.ts';
import type { PageDO } from './page/page-do.ts';

/** Bindings del Worker. Se irán añadiendo en cada PR de M2 (D1, PageDO). */
export interface Env extends BaseEnv, LimitEnv {
  /** Índice global (ADR 0001). */
  DB: D1Database;
  /** Un Durable Object por página. Solo se usa a través de page-stub.ts (ESLint). */
  PAGE: DurableObjectNamespace<PageDO>;
  /** GitHub App con la que se entra (ADR 0028). Sin las dos, no se puede entrar. */
  GITHUB_CLIENT_ID?: string;
  /** Secreto: solo con `wrangler secret put` o en `.dev.vars`. */
  GITHUB_CLIENT_SECRET?: string;
  /** Nombre de la GitHub App en su dirección: para enseñar dónde se conectan los repos. */
  GITHUB_APP_SLUG?: string;
  /** Secreto con el que GitHub firma sus avisos (ADR 0034). Sin él, no se aceptan. */
  GITHUB_WEBHOOK_SECRET?: string;
  /** Ids numéricos de GitHub de las personas invitadas, separados por comas. */
  INVITED_GITHUB_IDS?: string;
  /** `si`: entra cualquiera con GitHub, hasta `MAX_ACCOUNTS` cuentas (ADR 0037). */
  OPEN_SIGNUP?: string;
  MAX_ACCOUNTS?: string;
  /** Quién modera, igual que las personas invitadas. */
  ADMIN_GITHUB_IDS?: string;
  /** Usuario de GitHub de quien lleva la instancia. Sale en el aviso de privacidad. */
  OPERATOR_LOGIN?: string;
}

/**
 * La plataforma completa: páginas en Durable Objects, con su índice en D1. `send` es con lo que
 * se habla con GitHub.
 */
export function createApp(send: typeof fetch = (input, init) => fetch(input, init)) {
  const app = createBase<Env>(undefined, undefined, {
    [WEBHOOK_PATH]: MAX_WEBHOOK_BYTES,
    [CV_PATH]: MAX_CV_BYTES,
    [CREW_PATH]: MAX_BEAT_BYTES,
    [LINK_PATH]: MAX_BEAT_BYTES,
    [PLAN_PATH]: MAX_PLAN_BYTES,
  });

  // Antes que ninguna ruta. Los avisos de GitHub no: vienen firmados y todos de las mismas direcciones.
  app.on(
    ['PUT', 'POST', 'DELETE'],
    ['/api/my/*', '/api/admin/*', '/auth/*'],
    limited('LIMIT_WRITE'),
  );
  app.on('GET', '/auth/*', limited('LIMIT_WRITE'));
  app.post(LINK_PATH, limited('LIMIT_WRITE'));
  app.post('/api/p/:slug/report', limited('LIMIT_RARE'));
  for (const path of ['/api/*', '/cv/*']) app.use(path, limited('LIMIT_READ'));

  // La portada: entrar y, cuando se está dentro, tu cuenta. El mismo HTML que el resto.
  app.get('/', (c) => shell(c.env, c.req.url, ['/index.html']));
  // No dicen si se está dentro ni si se modera: eso lo pregunta la web en /api/me.
  for (const path of ['/editar', '/explorar', '/privacidad', '/moderar']) {
    app.get(path, (c) => shell(c.env, c.req.url, ['/index.html']));
  }
  addCvRoutes(app);
  addAuthRoutes(app, send);
  addOwnerRoutes(app, send);
  addGithubRoutes(app);
  addLiveRoutes(app);
  addCrewRoutes(app);
  addNeighbourRoutes(app);

  // Página pública. Slug inexistente, reservado o inválido, página sin config o con una
  // config que ya no vale: la MISMA respuesta que cualquier ruta desconocida. Solo lee.
  // El modo de visita lo decide el servidor; ningún parámetro del cliente lo cambia.
  app.get('/api/p/:slug', async (c) => {
    const id = await pageIdBySlug(c.env.DB, c.req.param('slug'));
    const page = id && (await pageStub(c.env, id).getPublicPage());
    if (!page) return notFound(c);
    // La dirección, la del índice: es por la que se ha entrado.
    const { slug } = c.req.param();
    // Sin un código no sale ni un dato real (ADR 0035): la web lo ofrece, siempre igual.
    const body: PublicPage = { ...page, page: { ...page.page, slug }, live: true };
    return c.json(body, 200, PUBLIC_PAGE_CACHE);
  });

  return app;
}
