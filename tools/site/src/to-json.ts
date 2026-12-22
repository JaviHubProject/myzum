/**
 * `node tools/site/src/to-json.ts <archivo.myzum.yaml>`: escribe al lado el mismo contenido en
 * JSON, que es lo que importa el editor (ADR 0030). No sube nada.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../../dev-seed/src/seed.ts';

/** Solo ahí: git ignora esa carpeta, y el archivo lleva datos personales. */
const LOCAL = fileURLToPath(new URL('../../../local', import.meta.url));

const [file] = process.argv.slice(2);
const inLocal = !relative(LOCAL, resolve(file ?? '')).startsWith('..');
if (!file || !inLocal || !/\.ya?ml$/.test(file)) {
  console.error('✖ Uso: node tools/site/src/to-json.ts local/<nombre>.myzum.yaml');
  process.exit(1);
}
const loaded = loadConfig(readFileSync(resolve(file), 'utf8'));
if (!loaded.ok) {
  console.error(`✖ ${loaded.issues.join('\n  ')}`);
  process.exit(1);
}
const out = file.replace(/\.ya?ml$/, '.json');
writeFileSync(resolve(out), `${JSON.stringify(JSON.parse(loaded.json), null, 2)}\n`, {
  flag: 'wx',
});
console.log(`✔ ${out}`);
