import { defineConfig } from 'vitest/config';

/** Tests en un navegador de verdad contra `wrangler dev`: `pnpm test:e2e`. */
export default defineConfig({
  root: import.meta.dirname,
  test: {
    name: 'e2e',
    include: ['*.e2e.ts'],
    globalSetup: ['./server.ts'],
    // Un solo Worker y un solo navegador: los archivos, uno detrás de otro.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
    retry: 0,
  },
});
