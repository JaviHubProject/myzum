import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: {
    target: 'es2023',
    // Separado de `assets/kenney/`, que no lleva hash en el nombre (public/_headers).
    assetsDir: 'assets/app',
    // Nada de recursos incrustados en `data:` (ADR 0024).
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
    // Three.js pesa eso; el tope de verdad, comprimido, está en test/build.test.ts.
    chunkSizeWarningLimit: 800,
  },
  test: { name: 'web', include: ['test/**/*.test.ts'] },
});
