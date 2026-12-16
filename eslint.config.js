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

/** Propiedades prohibidas en todo el repo (se repiten en bloques que amplían la lista). */
const restrictedProperties = [
  ...htmlSinks,
  { object: 'document', property: 'write', message: 'Prohibido: document.write' },
  { property: 'insertAdjacentHTML', message: 'Prohibido: usa h()/insertAdjacentElement' },
  { property: 'createContextualFragment', message: 'Prohibido: parsea HTML sin sanear' },
];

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
      'no-restricted-properties': ['error', ...restrictedProperties],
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
      // Ids y tokens solo con crypto.getRandomValues (ADR 0001).
      'no-restricted-properties': [
        'error',
        ...restrictedProperties,
        { object: 'Math', property: 'random', message: 'Usa crypto.getRandomValues.' },
      ],
      // SQL siempre como literal constante con parámetros `?` y .bind(): nunca construido
      // con plantillas, concatenaciones ni variables (inyección SQL).
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.property.name='prepare']:not([arguments.0.type='Literal']):not([arguments.0.type='TemplateLiteral'][arguments.0.expressions.length=0])",
          message:
            'SQL: usa un literal constante con ? y .bind(). Nada de plantillas ni variables.',
        },
        {
          selector: "CallExpression[callee.property.name='exec'][callee.object.name=/^(db|DB)$/]",
          message:
            'D1 exec() ejecuta SQL sin parámetros: usa prepare().bind(). Las migraciones van por Wrangler.',
        },
      ],
    },
  },
);
