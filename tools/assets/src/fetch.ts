import { ensurePack, PackError } from './lib/fetch-pack.ts';
import { loadLock } from './lib/lock.ts';
import { CACHE_DIR, LOCK_PATH, VENDOR_DIR } from './lib/paths.ts';

const lock = loadLock(LOCK_PATH);
const mirror = process.env['MYZUM_ASSETS_MIRROR'];
let failed = false;

for (const pack of lock.packs) {
  try {
    const { status, path } = await ensurePack(pack, {
      vendorDir: VENDOR_DIR,
      cacheDir: CACHE_DIR,
      mirror,
    });
    const how = status === 'vendor' ? 'presente en vendor/' : 'descargado';
    console.log(
      `✔ ${pack.name} ${pack.version} (${pack.license}): ${how}, SHA-256 verificado → ${path}`,
    );
  } catch (err) {
    failed = true;
    console.error(`✖ ${err instanceof PackError ? err.message : String(err)}`);
  }
}

process.exit(failed ? 1 : 0);
