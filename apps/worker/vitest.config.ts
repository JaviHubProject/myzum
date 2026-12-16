import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineProject } from 'vitest/config';

// Ruta absoluta: los tests se lanzan desde la raíz del monorepo.
const migrations = await readD1Migrations(
  decodeURIComponent(new URL('./migrations', import.meta.url).pathname),
);

// Los tests corren dentro de workerd (el runtime real de Workers), no en Node.
export default defineProject({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          // Host de los tests de integración, con HSTS para poder comprobarlo.
          ALLOWED_HOSTS: 'myzum.test',
          HSTS_HOST: 'myzum.test',
          // Migraciones de D1 que aplica test/setup.ts antes de cada archivo.
          TEST_MIGRATIONS: migrations,
        },
      },
    }),
  ],
  test: { name: 'worker', setupFiles: ['./test/setup.ts'] },
});
