import { readFileSync } from 'node:fs';

/** Licencias aceptadas para assets: libres y sin restricciones de uso (CONTRIBUTING.md). */
export const ALLOWED_LICENSES = ['CC0-1.0', 'MIT', 'OFL-1.1', 'CC-BY-4.0'] as const;
export type AllowedLicense = (typeof ALLOWED_LICENSES)[number];

export interface Pack {
  id: string;
  name: string;
  version: string;
  author: string;
  license: AllowedLicense;
  sourcePage: string;
  file: string;
  url: string | null;
  sha256: string;
  modelsDir: string;
}

export interface AssetsLock {
  lockVersion: 1;
  packs: Pack[];
}

const SHA256_RE = /^[0-9a-f]{64}$/;
const SAFE_FILE_RE = /^[A-Za-z0-9._-]+\.zip$/;

export class LockError extends Error {}

/** Valida la forma del lockfile. Lanza LockError con el primer problema encontrado. */
export function parseLock(raw: unknown): AssetsLock {
  if (typeof raw !== 'object' || raw === null) throw new LockError('lock: no es un objeto');
  const lock = raw as Partial<AssetsLock>;
  if (lock.lockVersion !== 1) throw new LockError('lock: lockVersion debe ser 1');
  if (!Array.isArray(lock.packs) || lock.packs.length === 0) {
    throw new LockError('lock: packs vacío');
  }
  const ids = new Set<string>();
  for (const p of lock.packs) {
    const where = `lock: pack ${JSON.stringify(p?.id)}`;
    if (typeof p.id !== 'string' || ids.has(p.id))
      throw new LockError(`${where}: id inválido o repetido`);
    ids.add(p.id);
    if (!SHA256_RE.test(p.sha256)) throw new LockError(`${where}: sha256 debe ser hex de 64`);
    // El nombre de archivo se usa como ruta: nada de separadores ni "..".
    if (!SAFE_FILE_RE.test(p.file)) throw new LockError(`${where}: nombre de archivo no permitido`);
    if (!(ALLOWED_LICENSES as readonly string[]).includes(p.license)) {
      throw new LockError(`${where}: licencia ${p.license} no permitida`);
    }
    if (p.url !== null && !String(p.url).startsWith('https://')) {
      throw new LockError(`${where}: url debe ser https o null`);
    }
    if (typeof p.modelsDir !== 'string' || p.modelsDir.includes('..')) {
      throw new LockError(`${where}: modelsDir inválido`);
    }
  }
  return lock as AssetsLock;
}

export function loadLock(path: string): AssetsLock {
  return parseLock(JSON.parse(readFileSync(path, 'utf8')));
}
