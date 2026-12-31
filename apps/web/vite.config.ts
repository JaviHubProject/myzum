import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { defineConfig } from 'vitest/config';

/**
 * El script que se instala en el equipo de quien conecta su IA (ADR 0052): el mismo del repo, sin los
 * tipos y sin minificar, para que se pueda leer antes de ejecutarlo.
 */
const equipo = {
  name: 'myzum:equipo',
  generateBundle(this: { emitFile: (file: object) => void }) {
    const source = readFileSync(new URL('../../.claude/hooks/equipo.ts', import.meta.url), 'utf8');
    this.emitFile({
      type: 'asset',
      fileName: 'assets/equipo.mjs',
      // Donde había tipos quedan huecos.
      source: stripTypeScriptTypes(source)
        .replace(/[ \t]+$/gm, '')
        .replace(/\n{3,}/g, '\n\n'),
    });
  },
};

export default defineConfig({
  plugins: [equipo],
  build: {
    target: 'es2023',
    // Separado de `assets/kenney/`, que no lleva hash en el nombre (public/_headers).
    assetsDir: 'assets/app',
    // Nada de recursos incrustados en `data:` (ADR 0024).
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    reportCompressedSize: false,
    // El lector de PDF del editor pesa eso; el tope de verdad, comprimido, en test/build.test.ts.
    chunkSizeWarningLimit: 1700,
  },
  test: { name: 'web', include: ['test/**/*.test.ts'] },
});
