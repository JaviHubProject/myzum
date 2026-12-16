// @ts-check
import js from '@eslint/js';
import globals from 'globals';
import nounsanitized from 'eslint-plugin-no-unsanitized';
import tseslint from 'typescript-eslint';

/** Sumideros de HTML prohibidos en todo el repo (ver CLAUDE.md: "nada de innerHTML con datos"). */
const htmlSinks = ['innerHTML', 'outerHTML'].map((property) => ({
  property,
  message: 'Prohibido: usa h()/textContent. Ver docs/adr/0010-csp-y-trusted-types.md',
}));

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      'prototipos/**',
      'vendor/**',
      '.assets-cache/**',
      'apps/web/public/assets/kenney/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  nounsanitized.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
    rules: {
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      'no-restricted-properties': [
        'error',
        ...htmlSinks,
        { object: 'document', property: 'write', message: 'Prohibido: document.write' },
        { property: 'insertAdjacentHTML', message: 'Prohibido: usa h()/insertAdjacentElement' },
        { property: 'createContextualFragment', message: 'Prohibido: parsea HTML sin sanear' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // En tests se permite `!` para acceder a fixtures conocidos sin ruido.
    files: ['**/test/**', '**/*.test.ts'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    // El servidor nunca debe poder generar ni temporizar actividad simulada:
    // así el modo simulación no tiene side channels por construcción (ADR 0005).
    files: ['apps/worker/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@myzum/simulator', '@myzum/simulator/*', '**/packages/simulator/**'],
              message: 'El worker no puede importar el simulador (ADR 0005).',
            },
          ],
        },
      ],
    },
  },
);
