import { closeSync, openSync, readdirSync, readSync } from 'node:fs';
import { extname, join, matchesGlob, relative, sep } from 'node:path';
import { ALLOWED_LICENSES } from './lock.ts';

/** Extensiones que se consideran assets y necesitan entrada en ASSETS_LICENSES.md. */
export const ASSET_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.avif',
  '.svg',
  '.ico',
  '.glb',
  '.gltf',
  '.bin',
  '.ktx2',
  '.obj',
  '.fbx',
  '.mtl',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.mp3',
  '.ogg',
  '.wav',
]);

/** Carpetas que no se recorren: dependencias, salidas temporales, datos locales y zips originales. */
export const IGNORED_DIRS = new Set([
  '.git',
  'node_modules',
  'vendor',
  'dist',
  'coverage',
  '.assets-cache',
  '.wrangler',
  'local',
  '.claude',
]);

export interface LicenseEntry {
  glob: string;
  name: string;
  author: string;
  license: string;
  source: string;
}

const BEGIN = '<!-- assets:begin -->';
const END = '<!-- assets:end -->';

/**
 * Lee la tabla entre los marcadores `assets:begin`/`assets:end`. Cada fila:
 * | `glob` | nombre | autor | licencia | origen |
 */
export function parseLicenseTable(markdown: string): LicenseEntry[] {
  const start = markdown.indexOf(BEGIN);
  const end = markdown.indexOf(END);
  if (start < 0 || end < start)
    throw new Error('ASSETS_LICENSES.md: faltan los marcadores assets:begin/end');
  const entries: LicenseEntry[] = [];
  for (const line of markdown.slice(start + BEGIN.length, end).split('\n')) {
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    const glob = /^`([^`]+)`$/.exec(cells[0] ?? '')?.[1];
    if (!glob || cells.length < 5) continue; // cabecera, separador o línea vacía
    const [, name = '', author = '', license = '', source = ''] = cells;
    entries.push({ glob, name, author, license, source });
  }
  return entries;
}

/** Un .json es un asset si es glTF en JSON (tiene `asset.version`), como los de prototipos/. */
function isGltfJson(path: string): boolean {
  const fd = openSync(path, 'r');
  try {
    const buf = Buffer.alloc(4096);
    const n = readSync(fd, buf, 0, buf.length, 0);
    return /"asset"\s*:\s*\{[^}]*"version"\s*:/.test(buf.subarray(0, n).toString('utf8'));
  } finally {
    closeSync(fd);
  }
}

export function isAssetFile(path: string): boolean {
  const ext = extname(path).toLowerCase();
  if (ASSET_EXTENSIONS.has(ext)) return true;
  return ext === '.json' && isGltfJson(path);
}

/** Recorre el árbol y devuelve las rutas relativas (con `/`) de los assets encontrados. */
export function findAssets(root: string, dir = root, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) findAssets(root, full, out);
    } else if (entry.isFile() && isAssetFile(full)) {
      out.push(relative(root, full).split(sep).join('/'));
    }
  }
  return out.sort();
}

export interface LicenseReport {
  /** Assets que no casan con ninguna entrada. */
  unlicensed: string[];
  /** Entradas con una licencia fuera de la lista permitida. */
  disallowed: LicenseEntry[];
  /** Entradas sin autor u origen. */
  incomplete: LicenseEntry[];
}

/**
 * Marca reservada (TRADEMARK.md, ADR 0012): solo se admite para los archivos de la marca
 * del propio proyecto. Así nadie puede colar un asset con licencia restrictiva
 * etiquetándolo como "marca".
 */
export const TRADEMARK_LICENSE = 'LicenseRef-Myzum-Trademark';
export const TRADEMARK_DIR = 'assets/brand/';

function isAllowedEntry(e: LicenseEntry): boolean {
  if (e.license === TRADEMARK_LICENSE) return e.glob.startsWith(TRADEMARK_DIR);
  return (ALLOWED_LICENSES as readonly string[]).includes(e.license);
}

export function checkLicenses(assets: string[], entries: LicenseEntry[]): LicenseReport {
  return {
    unlicensed: assets.filter((a) => !entries.some((e) => matchesGlob(a, e.glob))),
    disallowed: entries.filter((e) => !isAllowedEntry(e)),
    incomplete: entries.filter((e) => !e.author || !e.source || !e.name),
  };
}
