import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';

/** SHA-256 en hexadecimal de un archivo, leído en streaming. */
export async function sha256File(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

/** Compara dos hashes hexadecimales sin atajos por longitud de prefijo común. */
export function sameHash(a: string, b: string): boolean {
  const ba = Buffer.from(a.toLowerCase(), 'utf8');
  const bb = Buffer.from(b.toLowerCase(), 'utf8');
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
