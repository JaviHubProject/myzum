import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Ids de modelo y de animación: se usan para construir rutas, así que solo caracteres seguros. */
export const SAFE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

export interface PresetAssets {
  preset: string;
  furniture: { pack: string; models: string[] };
  catalogue?: { pack: string; models: string[] };
  characters: { pack: string; models: string[]; accessories: string[]; animations: string[] };
}

export function parsePresetAssets(raw: unknown, source: string): PresetAssets {
  const p = raw as PresetAssets;
  const ids = [
    p?.preset,
    ...(p?.furniture?.models ?? []),
    ...(p?.catalogue?.models ?? []),
    ...(p?.characters?.models ?? []),
    ...(p?.characters?.accessories ?? []),
  ];
  if (!p?.preset || !p.furniture?.pack || !p.characters?.pack) {
    throw new Error(`${source}: faltan preset, furniture.pack o characters.pack`);
  }
  for (const id of ids) {
    if (typeof id !== 'string' || !SAFE_ID_RE.test(id)) {
      throw new Error(`${source}: id no permitido ${JSON.stringify(id)}`);
    }
  }
  if (!Array.isArray(p.characters.animations) || p.characters.animations.length === 0) {
    throw new Error(`${source}: characters.animations vacío`);
  }
  return p;
}

/** Carga todos los `<preset>.assets.json` de la carpeta de presets del motor. */
export function loadPresetAssets(dir: string): PresetAssets[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.assets.json'))
    .sort()
    .map((f) => parsePresetAssets(JSON.parse(readFileSync(join(dir, f), 'utf8')), f));
}
