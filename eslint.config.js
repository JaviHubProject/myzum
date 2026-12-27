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

/** El worker no puede importar el simulador (ADR 0005). */
const noSimulator = {
  group: ['@myzum/simulator', '@myzum/simulator/*', '**/packages/simulator/**'],
  message: 'El worker no puede importar el simulador (ADR 0005).',
};

/** dev-entry.ts solo lo usa `wrangler dev`: el código de producción nunca lo importa (ADR 0016). */
const noDevEntry = {
  group: ['**/dev-entry', '**/dev-entry.ts', '**/dev/*'],
  message: 'dev-entry.ts es solo de desarrollo: producción nunca lo importa (ADR 0016).',
};

/** Un PageId solo nace en D1 o en el generador: nadie más puede validarlo desde texto. */
const noIdSchemas = {
  name: '@myzum/shared',
  importNames: ['pageId', 'accountId'],
  message: 'Un PageId/AccountId solo sale de src/db o src/ids.ts (ADR 0001).',
};

/** SQL siempre como literal constante con parámetros: nunca plantillas ni variables. */
const sqlRules = [
  {
    selector:
      "CallExpression[callee.property.name='prepare']:not([arguments.0.type='Literal']):not([arguments.0.type='TemplateLiteral'][arguments.0.expressions.length=0])",
    message: 'SQL: usa un literal constante con ? y .bind(). Nada de plantillas ni variables.',
  },
  {
    selector:
      "CallExpression[callee.property.name='exec']:matches([callee.object.name=/^(db|DB)$/], [callee.object.property.name=/^(db|DB)$/])",
    message:
      'D1 exec() ejecuta SQL sin parámetros: usa prepare().bind(). Las migraciones van por Wrangler.',
  },
  {
    selector:
      "CallExpression[callee.property.name='exec']:matches([callee.object.name='sql'], [callee.object.property.name='sql']):not([arguments.0.type='Literal']):not([arguments.0.type='TemplateLiteral'][arguments.0.expressions.length=0])",
    message: 'SQL del DO: literal constante con parámetros `?`.',
  },
];

/** Solo page-stub.ts puede tocar el binding de los DOs de página. */
const noPageBinding = {
  selector: "MemberExpression[property.name='PAGE']",
  message: 'Usa pageStub() de src/page/page-stub.ts: es la única entrada a un PageDO.',
};

/** Lo mismo con `import()`, que `no-restricted-imports` no ve. */
const noLazySimulator = {
  selector:
    'ImportExpression > Literal[value=/(^@myzum\\u002Fsimulator|packages\\u002Fsimulator)/]',
  message: noSimulator.message,
};

/** Nada de fabricar ids con un cast. */
const noIdCasts = {
  selector: 'TSAsExpression[typeAnnotation.typeName.name=/^(PageId|AccountId)$/]',
  message: 'No fabriques un PageId/AccountId con un cast: sale de src/db o src/ids.ts.',
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/.wrangler/**',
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
        { patterns: [noSimulator, noDevEntry], paths: [noIdSchemas] },
      ],
      // Ids y tokens solo con crypto.getRandomValues (ADR 0001).
      'no-restricted-properties': [
        'error',
        ...restrictedProperties,
        { object: 'Math', property: 'random', message: 'Usa crypto.getRandomValues.' },
      ],
      'no-restricted-syntax': ['error', ...sqlRules, noLazySimulator, noPageBinding, noIdCasts],
    },
  },
  {
    // Únicos sitios donde nace un PageId/AccountId: el generador y el índice de D1.
    files: ['apps/worker/src/ids.ts', 'apps/worker/src/db/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noSimulator, noDevEntry] }],
      'no-restricted-syntax': ['error', ...sqlRules, noLazySimulator, noPageBinding],
    },
  },
  {
    // El punto de entrada de desarrollo y su ruta de siembra (ADR 0016).
    files: ['apps/worker/src/dev-entry.ts', 'apps/worker/src/dev/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noSimulator], paths: [noIdSchemas] }],
    },
  },
  {
    // Los tests pueden importar los esquemas para comprobar el formato (no fabrican ids).
    files: ['apps/worker/test/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [noSimulator] }] },
  },
  {
    // Única puerta de entrada a los Durable Objects de página.
    files: ['apps/worker/src/page/page-stub.ts'],
    rules: { 'no-restricted-syntax': ['error', ...sqlRules, noLazySimulator, noIdCasts] },
  },
);
