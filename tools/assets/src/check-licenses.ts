import { readFileSync } from 'node:fs';
import { checkLicenses, findAssets, parseLicenseTable } from './lib/licenses.ts';
import { LICENSES_MD, REPO_ROOT } from './lib/paths.ts';

const entries = parseLicenseTable(readFileSync(LICENSES_MD, 'utf8'));
const assets = findAssets(REPO_ROOT);
const report = checkLicenses(assets, entries);

let failed = false;
if (report.unlicensed.length > 0) {
  failed = true;
  console.error('✖ Assets sin entrada en ASSETS_LICENSES.md:');
  for (const a of report.unlicensed) console.error(`  - ${a}`);
}
for (const e of report.disallowed) {
  failed = true;
  console.error(`✖ Licencia no permitida "${e.license}" en ${e.glob}`);
}
for (const e of report.incomplete) {
  failed = true;
  console.error(`✖ Entrada incompleta (nombre, autor u origen) en ${e.glob}`);
}

if (failed) {
  console.error(
    '\nAñade cada asset a ASSETS_LICENSES.md con su origen, autor y licencia (docs/assets.md).',
  );
  process.exit(1);
}
console.log(
  `✔ ${assets.length} assets cubiertos por ${entries.length} entradas de ASSETS_LICENSES.md`,
);
