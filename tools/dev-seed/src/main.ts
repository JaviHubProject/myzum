import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertLocalUrl, loadConfig, parseDevVars } from './seed.ts';
import type { LoadedConfig } from './seed.ts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const DEV_VARS = join(ROOT, 'apps/worker/.dev.vars');

const base = assertLocalUrl(process.env['MYZUM_DEV_URL'] ?? 'http://localhost:8787');

let token: string | undefined;
try {
  token = parseDevVars(readFileSync(DEV_VARS, 'utf8'))['DEV_SEED_TOKEN'];
} catch {
  token = undefined;
}
if (!token) {
  console.error(
    '✖ Falta DEV_SEED_TOKEN en apps/worker/.dev.vars (ver apps/worker/.dev.vars.example).',
  );
  process.exit(1);
}

const args = process.argv.slice(2);
const files = args.length
  ? args.map((f) => resolve(process.env['INIT_CWD'] ?? process.cwd(), f))
  : readdirSync(join(ROOT, 'local'))
      .filter((f) => f.endsWith('.myzum.yaml'))
      .map((f) => join(ROOT, 'local', f));
if (files.length === 0) {
  console.error('✖ No hay ningún local/*.myzum.yaml.');
  process.exit(1);
}

// 1. Validar TODO antes de enviar nada.
const loaded: [string, Extract<LoadedConfig, { ok: true }>][] = [];
let invalid = false;
for (const file of files) {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    invalid = true;
    console.error(`✖ No se puede leer ${file} (las rutas son relativas a la raíz del repo).`);
    continue;
  }
  const result = loadConfig(text);
  if (!result.ok) {
    invalid = true;
    console.error(`✖ ${basename(file)}:`);
    for (const issue of result.issues) console.error(`    ${issue}`);
  } else {
    loaded.push([file, result]);
  }
}
if (invalid) {
  console.error('No se ha enviado nada: corrige los errores y vuelve a probar.');
  process.exit(1);
}

// 2. Enviar al Worker local.
for (const [file, cfg] of loaded) {
  const res = await fetch(new URL(`/__dev/seed/${cfg.slug}`, base), {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'x-myzum-owner-login': cfg.ownerLogin,
    },
    body: cfg.json,
  }).catch(() => null);
  if (!res) {
    console.error(`✖ No hay ningún Worker en ${base.origin}: arranca antes \`pnpm dev:worker\`.`);
    process.exit(1);
  }
  const body = await res.text();
  if (!res.ok) {
    console.error(`✖ ${basename(file)} → ${res.status} ${body}`);
    if (res.status === 404)
      console.error('  ¿Está `pnpm dev:worker` en marcha y el token coincide?');
    process.exitCode = 1;
    continue;
  }
  const { revision, created } = JSON.parse(body) as { revision: number; created: boolean };
  console.log(
    `✔ ${basename(file)} → ${cfg.slug} (revisión ${revision}${created ? ', página nueva' : ''})`,
  );
  console.log(`  ${new URL(`/api/p/${cfg.slug}`, base).href}`);
}
