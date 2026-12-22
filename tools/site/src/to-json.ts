/**
 * `node tools/site/src/to-json.ts <archivo.myzum.yaml>`: escribe al lado el mismo contenido en
 * JSON, que es lo que importa el editor (ADR 0030). No sube nada.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadConfig } from '../../dev-seed/src/seed.ts';

const [file] = process.argv.slice(2);
if (!file || !/\.ya?ml$/.test(file)) {
  console.error('✖ Uso: node tools/site/src/to-json.ts local/<nombre>.myzum.yaml');
  process.exit(1);
}
const loaded = loadConfig(readFileSync(resolve(file), 'utf8'));
if (!loaded.ok) {
  console.error(`✖ ${loaded.issues.join('\n  ')}`);
  process.exit(1);
}
const out = file.replace(/\.ya?ml$/, '.json');
writeFileSync(resolve(out), `${JSON.stringify(JSON.parse(loaded.json), null, 2)}\n`);
console.log(`✔ ${out}`);
