import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineProject } from 'vitest/config';

// Los tests corren dentro de workerd (el runtime real de Workers), no en Node.
export default defineProject({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      // Host de los tests de integración, con HSTS para poder comprobarlo.
      miniflare: { bindings: { ALLOWED_HOSTS: 'myzum.test', HSTS_HOST: 'myzum.test' } },
    }),
  ],
  test: { name: 'worker' },
});
