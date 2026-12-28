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
    // Las máquinas de la CI dibujan el 3D sin gráfica: el recorrido más largo pasa del minuto.
    testTimeout: 150_000,
    hookTimeout: 60_000,
    retry: 0,
  },
});
