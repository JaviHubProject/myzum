import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorkersTypesPairing } from './cloudflare-pairing.ts';
import type { PackageJson } from './cloudflare-pairing.ts';
import { findInvisible, isProbablyText } from './invisible.ts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
let failed = false;

// 1. Trojan Source: caracteres bidi o invisibles literales en archivos versionados.
const files = execFileSync(
  'git',
  ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  { cwd: ROOT, encoding: 'utf8' },
)
  .split('\0')
  .filter(Boolean);
let scanned = 0;
for (const file of files) {
  let bytes: Buffer;
  try {
    bytes = readFileSync(join(ROOT, file));
  } catch {
    continue; // borrado en el árbol de trabajo
  }
  if (!isProbablyText(file, bytes)) continue;
  scanned++;
  for (const hit of findInvisible(bytes.toString('utf8'))) {
    failed = true;
    console.error(`✖ ${file}:${hit.line}:${hit.column} carácter invisible/bidi ${hit.codepoint}`);
  }
}
console.log(`✔ ${scanned} archivos sin caracteres bidi ni de anchura cero literales`);

// 2. Pareja wrangler / @cloudflare/workers-types.
const workerDir = join(ROOT, 'apps/worker');
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as PackageJson;
const wrangler = readJson(realpathSync(join(workerDir, 'node_modules/wrangler/package.json')));
const pairing = checkWorkersTypesPairing(readJson(join(workerDir, 'package.json')), wrangler);
if (pairing) {
  failed = true;
  console.error(`✖ ${pairing}`);
} else {
  console.log(`✔ @cloudflare/workers-types coincide con wrangler ${wrangler.version ?? ''}`);
}

process.exitCode = failed ? 1 : 0;
