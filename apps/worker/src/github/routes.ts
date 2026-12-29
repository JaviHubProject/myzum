import type { Context, Hono } from 'hono';
import { isInvited } from '../auth/routes.ts';
import type { Env } from '../app.ts';
import { NO_STORE, notFound } from '../base.ts';
import type { ErrorBody } from '../base.ts';
import {
  dropPublicRepos,
  forgetInstallation,
  forgetRepos,
  pageOfGithub,
  pageOfOwner,
  reposOfInstallation,
  saveRepos,
} from '../db/repos.ts';
import { pageStub } from '../page/page-stub.ts';
import { fromInstallation, fromRepo, isRepoEvent } from './extract.ts';

type App = Hono<{ Bindings: Env; Variables: { host: string } }>;
type Ctx = Context<{ Bindings: Env; Variables: { host: string } }>;

export const WEBHOOK_PATH = '/webhooks/github';
/** Sin `push`, ningún aviso de los suscritos se acerca (ADR 0011). */
export const MAX_WEBHOOK_BYTES = 512 * 1024;
const INSTALLATION_EVENTS = ['installation', 'installation_repositories'];

/** HMAC-SHA256 de los bytes tal como llegan. `verify` compara en tiempo constante. */
export async function isSigned(
  secret: string,
  body: ArrayBuffer,
  signature: string | undefined,
): Promise<boolean> {
  const hex = /^sha256=([0-9a-f]{64})$/.exec(signature ?? '')?.[1];
  if (!hex) return false;
  const algorithm = { name: 'HMAC', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    algorithm,
    false,
    ['verify'],
  );
  const bytes = Uint8Array.from(hex.match(/../g) ?? [], (b) => parseInt(b, 16));
  return crypto.subtle.verify(algorithm, key, bytes, body);
}

/** Los avisos de GitHub (ADR 0011, 0034). Es la única entrada de datos reales. */
export function addGithubRoutes(app: App): void {
  app.post(WEBHOOK_PATH, async (c) => {
    const secret = c.env.GITHUB_WEBHOOK_SECRET;
    if (!secret) return notFound(c);
    const raw = await c.req.arrayBuffer();
    if (!(await isSigned(secret, raw, c.req.header('X-Hub-Signature-256')))) {
      return c.json<ErrorBody>({ error: 'forbidden' }, 401, NO_STORE);
    }
    const event = c.req.header('X-GitHub-Event') ?? '';
    const known = isRepoEvent(event) || INSTALLATION_EVENTS.includes(event);
    // `ping` y lo que no interesa: recibido, y nada más.
    if (known) {
      const body = parse(raw);
      const fits = isRepoEvent(event)
        ? await onRepo(c, event, fromRepo(event, body))
        : await onInstallation(c, fromInstallation(body));
      if (!fits) console.error('webhook_ignored', { event });
    }
    // Siempre lo mismo: GitHub no necesita saber si esa persona usa Myzum.
    return c.body(null, 202, NO_STORE);
  });
}

function parse(raw: ArrayBuffer): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return null;
  }
}

async function onRepo(c: Ctx, event: string, found: ReturnType<typeof fromRepo>): Promise<boolean> {
  if (!found) return false;
  const { ownerId, installationId, repo, signal, own } = found;
  // Un trabajo en cola: uno por trabajo y nada que contar, así que no se mira ni la base de datos.
  if (event === 'workflow_job' && !signal) return true;
  // Olvidar va antes que nada: también para quien ya no está invitado.
  if (found.gone) {
    // Primero lo que se enseña: si luego falla la lista del editor, no se ve nada de más.
    await forgetInPage(c, ownerId, [repo.id]);
    await forgetRepos(c.env.DB, ownerId, [repo.id]);
    await dropPublicRepos(c.env.DB, ownerId);
    return true;
  }
  const owner = await pageOfOwner(c.env.DB, ownerId, installationId, repo);
  if (!owner) return true;
  // Sin nada que contar, la página solo se entera de si el repo ha pasado a ser privado. Eso, también
  // si ya no está invitada: puede volver a estarlo, con lo que tenía guardado.
  const invited = isInvited(c.env, ownerId);
  if (owner.page) await pageStub(c.env, owner.page).ingest(repo, invited ? signal : null, own);
  if (repo.private && !owner.known) await dropPublicRepos(c.env.DB, ownerId);
  if (invited && !owner.known) await saveRepos(c.env.DB, ownerId, installationId, [repo]);
  return true;
}

async function onInstallation(
  c: Ctx,
  found: ReturnType<typeof fromInstallation>,
): Promise<boolean> {
  if (!found) return false;
  const { ownerId, installationId, added, removed } = found;
  if (found.gone) {
    await forgetInPage(c, ownerId, await reposOfInstallation(c.env.DB, ownerId, installationId));
    await forgetInstallation(c.env.DB, ownerId, installationId);
    return true;
  }
  if (removed.length) {
    await forgetInPage(c, ownerId, removed);
    await forgetRepos(c.env.DB, ownerId, removed);
  }
  if (isInvited(c.env, ownerId)) await saveRepos(c.env.DB, ownerId, installationId, added);
  return true;
}

/** Lo que ya no se puede ver en GitHub tampoco se queda en la página. */
async function forgetInPage(c: Ctx, ownerId: number, repos: readonly number[]): Promise<void> {
  const page = repos.length ? await pageOfGithub(c.env.DB, ownerId) : null;
  if (page) await pageStub(c.env, page).forgetRepos([...repos]);
}
