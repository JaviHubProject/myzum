import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { sameHash, sha256File } from './hash.ts';
import type { Pack } from './lock.ts';

/** Tamaño máximo aceptado al descargar un pack (los de Kenney rondan los 5 MB). */
export const MAX_PACK_BYTES = 64 * 1024 * 1024;

export class PackError extends Error {}

export interface EnsureOptions {
  vendorDir: string;
  cacheDir: string;
  /** Mirror opcional (https) con los zips por nombre de archivo, p. ej. una release propia. */
  mirror?: string | undefined;
  fetchImpl?: typeof fetch;
}

export type EnsureResult = { status: 'vendor' | 'downloaded'; path: string };

/**
 * Garantiza que el zip del pack está en vendorDir con el SHA-256 del lockfile.
 * - Si existe, solo lo verifica (nunca lo sobrescribe: un hash distinto es un error).
 * - Si falta, lo descarga a una carpeta temporal, lo verifica y solo entonces lo mueve.
 */
export async function ensurePack(pack: Pack, opts: EnsureOptions): Promise<EnsureResult> {
  const target = join(opts.vendorDir, pack.file);

  if (existsSync(target)) {
    const actual = await sha256File(target);
    if (!sameHash(actual, pack.sha256)) {
      throw new PackError(
        `${pack.file}: SHA-256 no coincide.\n  esperado ${pack.sha256}\n  obtenido ${actual}\n` +
          `Borra el archivo y vuelve a descargarlo de ${pack.sourcePage}, o revisa el lockfile.`,
      );
    }
    return { status: 'vendor', path: target };
  }

  const url = opts.mirror ? `${opts.mirror.replace(/\/+$/, '')}/${pack.file}` : pack.url;
  if (!url) {
    throw new PackError(
      `${pack.file}: no está en ${opts.vendorDir} y no hay URL de descarga estable.\n` +
        `Descárgalo de ${pack.sourcePage} y guárdalo como ${target},\n` +
        `o define MYZUM_ASSETS_MIRROR con una URL https que lo sirva.`,
    );
  }
  if (!url.startsWith('https://')) throw new PackError(`${pack.file}: solo se descarga por https`);

  await mkdir(opts.cacheDir, { recursive: true });
  const tmp = join(opts.cacheDir, `${pack.file}.part`);
  const res = await (opts.fetchImpl ?? fetch)(url, { redirect: 'follow' });
  if (!res.ok || !res.body)
    throw new PackError(`${pack.file}: descarga fallida (HTTP ${res.status})`);
  const declared = Number(res.headers.get('content-length') ?? '0');
  if (declared > MAX_PACK_BYTES)
    throw new PackError(`${pack.file}: demasiado grande (${declared} B)`);

  let seen = 0;
  const limited = Readable.fromWeb(res.body as never).map((chunk: Buffer) => {
    seen += chunk.length;
    if (seen > MAX_PACK_BYTES) throw new PackError(`${pack.file}: supera ${MAX_PACK_BYTES} B`);
    return chunk;
  });
  try {
    await pipeline(limited, createWriteStream(tmp));
    const actual = await sha256File(tmp);
    if (!sameHash(actual, pack.sha256)) {
      throw new PackError(
        `${pack.file}: el archivo descargado no coincide con el lockfile (obtenido ${actual}). ` +
          'No se ha guardado.',
      );
    }
    await mkdir(opts.vendorDir, { recursive: true });
    await rename(tmp, target);
  } finally {
    await rm(tmp, { force: true });
  }
  return { status: 'downloaded', path: target };
}
