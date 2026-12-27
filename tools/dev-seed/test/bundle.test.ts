import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseDevVars } from '../src/seed.ts';

const WORKER = fileURLToPath(new URL('../../../apps/worker/', import.meta.url));
const WRANGLER = realpathSync(join(WORKER, 'node_modules/wrangler/bin/wrangler.js'));

/** Lo que solo existe en dev-entry.ts: no puede aparecer en producción. */
const DEV_ONLY = [
  'myzum-dev-entry-only', // DEV_ENTRY_MARKER
  '/__dev/seed',
  'DEV_SEED_TOKEN',
  'x-myzum-owner-login',
  'dev-seed:',
  'addDevSeedRoute',
  'tokenMatches',
  'DEV_FAKE_GITHUB',
];

const out = mkdtempSync(join(tmpdir(), 'myzum-bundle-'));

/** `wrangler deploy --dry-run`: el mismo build que se desplegaría, sin subir nada. */
function build(dir: string, entry?: string): string {
  execFileSync(
    process.execPath,
    [WRANGLER, 'deploy', '--dry-run', '--outdir', dir, ...(entry ? [entry] : [])],
    { cwd: WORKER, stdio: 'pipe', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } },
  );
  return readdirSync(dir)
    .filter((f) => /\.(m?js|map)$/.test(f))
    .map((f) => readFileSync(join(dir, f), 'utf8'))
    .join('\n');
}

let prod = '';
let dev = '';
beforeAll(() => {
  prod = build(join(out, 'prod'));
  dev = build(join(out, 'dev'), 'src/dev-entry.ts');
}, 120_000);
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe('bundle de producción', () => {
  it('control: el bundle de desarrollo sí contiene la ruta de siembra', () => {
    for (const marker of DEV_ONLY) expect(dev, marker).toContain(marker);
  });

  it('no contiene la ruta, el nombre del token ni ningún código de dev-entry', () => {
    expect(prod).toContain('/api/p/'); // es el bundle de verdad
    for (const marker of DEV_ONLY) expect(prod, marker).not.toContain(marker);
  });

  it('no contiene el simulador: solo corre en el navegador (ADR 0005)', () => {
    // Aquí se ve también lo que la regla de ESLint no ve, como un import() dinámico.
    const source = readFileSync(join(WORKER, '../../packages/simulator/src/index.ts'), 'utf8');
    for (const marker of ['SCENARIOS', 'class Simulator', 'STORIES']) {
      expect(source, marker).toContain(marker);
      expect(prod + dev, marker).not.toContain(marker);
    }
  });

  it('no contiene el valor del token de .dev.vars (si existe)', () => {
    const file = join(WORKER, '.dev.vars');
    const token = existsSync(file)
      ? parseDevVars(readFileSync(file, 'utf8'))['DEV_SEED_TOKEN']
      : undefined;
    if (token) expect(prod).not.toContain(token);
    expect(prod).not.toMatch(/DEV_SEED|__dev/);
  });
});
