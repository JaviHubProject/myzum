import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkLicenses,
  findAssets,
  parseLicenseTable,
  TRADEMARK_LICENSE,
} from '../src/lib/licenses.ts';
import { LICENSES_MD, REPO_ROOT } from '../src/lib/paths.ts';

const table = (rows: string) => `# Licencias\n\n<!-- assets:begin -->
| Ruta | Nombre | Autor | Licencia | Origen |
| ---- | ------ | ----- | -------- | ------ |
${rows}
<!-- assets:end -->\n`;

describe('parseLicenseTable', () => {
  it('lee solo las filas con glob entre comillas invertidas', () => {
    const entries = parseLicenseTable(
      table(
        '| `models/**` | Pack | Kenney | CC0-1.0 | https://kenney.nl |\n| texto suelto | x | y | z | w |',
      ),
    );
    expect(entries).toEqual([
      {
        glob: 'models/**',
        name: 'Pack',
        author: 'Kenney',
        license: 'CC0-1.0',
        source: 'https://kenney.nl',
      },
    ]);
  });

  it('exige los marcadores', () => {
    expect(() => parseLicenseTable('| `a` | b | c | d | e |')).toThrow(/marcadores/);
  });
});

describe('findAssets + checkLicenses', () => {
  const tree = () => {
    const root = mkdtempSync(join(tmpdir(), 'myzum-lic-'));
    mkdirSync(join(root, 'img'), { recursive: true });
    mkdirSync(join(root, 'node_modules/x'), { recursive: true });
    mkdirSync(join(root, 'models'), { recursive: true });
    writeFileSync(join(root, 'img/logo.png'), '');
    writeFileSync(join(root, 'node_modules/x/ignored.png'), '');
    writeFileSync(join(root, 'models/desk.json'), '{"asset":{"version":"2.0"},"nodes":[]}');
    writeFileSync(join(root, 'models/config.json'), '{"name":"no es un modelo"}');
    return root;
  };

  it('detecta imágenes y glTF en JSON, e ignora node_modules y JSON normales', () => {
    expect(findAssets(tree())).toEqual(['img/logo.png', 'models/desk.json']);
  });

  it('falla con un asset sin entrada, una licencia restrictiva o una entrada incompleta', () => {
    const report = checkLicenses(
      ['img/logo.png', 'models/desk.json'],
      [
        { glob: 'models/**', name: 'Pack', author: 'Kenney', license: 'CC-BY-NC-4.0', source: 'x' },
        { glob: 'otros/**', name: 'Otro', author: '', license: 'CC0-1.0', source: 'x' },
      ],
    );
    expect(report.unlicensed).toEqual(['img/logo.png']);
    expect(report.disallowed.map((e) => e.glob)).toEqual(['models/**']);
    expect(report.incomplete.map((e) => e.glob)).toEqual(['otros/**']);
  });

  it('la licencia de marca reservada solo vale para assets/brand/', () => {
    const report = checkLicenses(
      ['assets/brand/logo.png', 'apps/web/public/otro.png'],
      [
        {
          glob: 'assets/brand/**',
          name: 'Marca',
          author: 'J',
          license: TRADEMARK_LICENSE,
          source: 'x',
        },
        {
          glob: 'apps/web/public/**',
          name: 'Otro',
          author: 'J',
          license: TRADEMARK_LICENSE,
          source: 'x',
        },
      ],
    );
    expect(report.disallowed.map((e) => e.glob)).toEqual(['apps/web/public/**']);
  });

  it('todos los assets del repo tienen entrada válida en ASSETS_LICENSES.md', () => {
    const report = checkLicenses(
      findAssets(REPO_ROOT),
      parseLicenseTable(readFileSync(LICENSES_MD, 'utf8')),
    );
    expect(report).toEqual({ unlicensed: [], disallowed: [], incomplete: [] });
  });
});
