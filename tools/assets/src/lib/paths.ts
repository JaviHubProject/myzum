import { resolve } from 'node:path';

/** Raíz del monorepo (tools/assets/src/lib → ../../../..). */
export const REPO_ROOT = resolve(import.meta.dirname, '../../../..');
export const LOCK_PATH = resolve(REPO_ROOT, 'tools/assets/assets.lock.json');
export const VENDOR_DIR = resolve(REPO_ROOT, 'vendor/kenney');
export const CACHE_DIR = resolve(REPO_ROOT, '.assets-cache');
export const PRESETS_DIR = resolve(REPO_ROOT, 'packages/engine/presets');
export const OUTPUT_DIR = resolve(REPO_ROOT, 'apps/web/public/assets/kenney');
export const LICENSES_MD = resolve(REPO_ROOT, 'ASSETS_LICENSES.md');
