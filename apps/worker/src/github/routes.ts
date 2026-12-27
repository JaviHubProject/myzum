import type { Context, Hono } from 'hono';
import { isInvited } from '../auth/routes.ts';
import type { Env } from '../app.ts';
import { NO_STORE, notFound } from '../base.ts';
import type { ErrorBody } from '../base.ts';
import { forgetInstallation, forgetRepos, pageOfOwner, saveRepos } from '../db/repos.ts';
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
        ? await onRepo(c, fromRepo(event, body))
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

async function onRepo(c: Ctx, found: ReturnType<typeof fromRepo>): Promise<boolean> {
  if (!found) return false;
  const { ownerId, installationId, repo, signal } = found;
  if (!isInvited(c.env, ownerId)) return true;
  if (found.gone) {
    await forgetRepos(c.env.DB, ownerId, [repo.id]);
    return true;
  }
  const owner = await pageOfOwner(c.env.DB, ownerId, installationId, repo);
  if (!owner) return true;
  if (!owner.known) await saveRepos(c.env.DB, ownerId, installationId, [repo]);
  if (owner.page && signal) await pageStub(c.env, owner.page).ingest(repo, signal);
  return true;
}

async function onInstallation(
  c: Ctx,
  found: ReturnType<typeof fromInstallation>,
): Promise<boolean> {
  if (!found) return false;
  const { ownerId, installationId, added, removed } = found;
  if (!isInvited(c.env, ownerId)) return true;
  if (found.gone) await forgetInstallation(c.env.DB, ownerId, installationId);
  else {
    await forgetRepos(c.env.DB, ownerId, removed);
    await saveRepos(c.env.DB, ownerId, installationId, added);
  }
  return true;
}
