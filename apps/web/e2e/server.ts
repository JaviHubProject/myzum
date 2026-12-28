import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TestProject } from 'vitest/node';
import { writeFixtures } from '../../../tools/assets/src/fixture.ts';
import { loadConfig, sendSeed } from '../../../tools/dev-seed/src/seed.ts';

declare module 'vitest' {
  interface ProvidedContext {
    /** Carpeta con los modelos de mentira. */
    models: string;
    /** Con el que GitHub firmaría sus avisos. */
    webhookSecret: string;
  }
}

const WORKER = fileURLToPath(new URL('../../worker/', import.meta.url));
const DEMO = fileURLToPath(new URL('../../../examples/demo.myzum.yaml', import.meta.url));
const WRANGLER = realpathSync(join(WORKER, 'node_modules/wrangler/bin/wrangler.js'));
/** El puerto está en `ALLOWED_HOSTS` de wrangler.jsonc. */
export const ORIGIN = 'http://localhost:8787';

/** Arranca el Worker de desarrollo con datos propios y siembra la página de ejemplo. */
export default async function setup(project: TestProject): Promise<() => void> {
  const state = mkdtempSync(join(tmpdir(), 'myzum-e2e-'));
  const models = join(state, 'models');
  await writeFixtures(models);
  project.provide('models', models);
  const [token, webhookSecret] = [randomBytes(32), randomBytes(32)].map((b) =>
    b.toString('hex'),
  ) as [string, string];
  project.provide('webhookSecret', webhookSecret);
  const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: 'true' };
  const local = ['--persist-to', state];
  execFileSync(
    process.execPath,
    [WRANGLER, 'd1', 'migrations', 'apply', 'myzum-index', '--local', ...local],
    { cwd: WORKER, env, stdio: 'pipe' },
  );
  // Una GitHub App inventada y un GitHub de mentira (`apps/worker/src/dev/github.ts`).
  const vars = [
    `DEV_SEED_TOKEN:${token}`,
    'GITHUB_CLIENT_ID:Iv1.e2e',
    'GITHUB_CLIENT_SECRET:inventado',
    'GITHUB_APP_SLUG:myzum-e2e',
    `GITHUB_WEBHOOK_SECRET:${webhookSecret}`,
    'INVITED_GITHUB_IDS:51,52,53,54,55',
    'ADMIN_GITHUB_IDS:53',
    'OPERATOR_LOGIN:moderadora',
    'DEV_FAKE_GITHUB:si',
  ].flatMap((v) => ['--var', v]);
  const args = ['dev', 'src/dev-entry.ts', ...local, ...vars];
  const worker = spawn(process.execPath, [WRANGLER, ...args], { cwd: WORKER, env, stdio: 'pipe' });
  let log = '';
  for (const out of [worker.stdout, worker.stderr]) out.on('data', (d: Buffer) => (log += d));
  const stop = () => {
    worker.kill();
    rmSync(state, { recursive: true, force: true, maxRetries: 5 });
  };
  // El token no debe acabar en el registro de la CI si algo falla.
  const fail = (why: string) => {
    stop();
    return new Error(
      `${why}\n${log.replaceAll(token, '***').replaceAll(webhookSecret, '***').slice(-2000)}`,
    );
  };

  for (let tries = 0; ; tries++) {
    const ok = await fetch(`${ORIGIN}/health`).then(
      (r) => r.ok,
      () => false,
    );
    if (ok && worker.exitCode === null) break;
    if (tries > 120 || worker.exitCode !== null) throw fail('wrangler dev no arranca');
    await new Promise((next) => setTimeout(next, 500));
  }
  const demo = loadConfig(readFileSync(DEMO, 'utf8'));
  if (!demo.ok) throw fail(`la página de ejemplo no vale: ${demo.issues.join('; ')}`);
  const seeded = await sendSeed(new URL(ORIGIN), token, demo);
  if (!seeded?.ok) throw fail(`la siembra ha fallado: ${seeded?.status ?? 'sin respuesta'}`);
  return stop;
}
