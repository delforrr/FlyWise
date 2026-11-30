// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const MODULOS = 'actividad|airlines|airports|auth|bts|catalogos|countries|etl|indicadores|metrics|routes|users|vuelos';
const FRAMEWORK =
  '^@nestjs/|^@prisma/|^(bullmq|ioredis|express|fastify|class-validator|class-transformer)(/|$)';
// Los adaptadores pueden lanzar las excepciones HTTP de @nestjs/common al validar fuentes (400 al administrador).
const FRAMEWORK_SIN_EXCEPCIONES =
  '^@nestjs/(?!common$)|^@prisma/|^(bullmq|ioredis|express|fastify|class-validator|class-transformer)(/|$)';
const TRANSPORTE = String.raw`\.(controller|processor|module|service|store)(\.js)?$`;

/** Regla de imports prohibidos para las carpetas de dominio, aplicación y adaptadores. */
const sinImports = (regex, message) => ({
  'no-restricted-syntax': [
    'error',
    {
      selector: 'ImportExpression, TSImportEqualsDeclaration',
      message: 'Usar imports estáticos para verificar los límites del módulo.',
    },
  ],
  'no-restricted-imports': ['error', { patterns: [{ regex, message }] }],
});

/** Límites de imports por capa; la prueba src/limites-imports.spec.ts los ejercita con una infracción conocida. */
export const limitesDeImports = [
  {
    files: [
      'src/entities/**/{domain,application}/**/*.ts',
      'src/{metrics,ingestion}/{domain,application}/**/*.ts',
    ],
    rules: sinImports(
      String.raw`(${FRAMEWORK}|(^|/)(adapters|infrastructure|prisma|redis|dto)(/|$)|${TRANSPORTE})`,
      'Dominio y aplicación usan contratos propios, sin depender de infraestructura o transporte.',
    ),
  },
  {
    // Un adaptador traduce un protocolo externo: no conoce persistencia, transporte ni otros módulos.
    files: ['src/adapters/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: sinImports(
      String.raw`(${FRAMEWORK_SIN_EXCEPCIONES}|(^|/)(infrastructure|dto)(/|$)|^(\.\./)+(${MODULOS})/|^(\.\./)+ingestion/(infrastructure|oag)(/|$)|${TRANSPORTE})`,
      'Los adaptadores solo dependen de entities, de los puertos de ingestion/application y de otros adaptadores.',
    ),
  },
  {
    // common es transversal: no depende de ningún módulo de negocio ni de proveedores.
    files: ['src/common/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: sinImports(
      String.raw`(^(\.\./)+(adapters|infrastructure|ingestion|entities|${MODULOS})/)`,
      'common no importa módulos de negocio ni adaptadores.',
    ),
  },
];

export default tseslint.config(
  ...limitesDeImports,
  {
    ignores: ['eslint.config.mjs', 'src/infrastructure/postgres/generated/**'],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  eslintPluginPrettierRecommended,
  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.jest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'warn',
      '@typescript-eslint/no-unsafe-argument': 'warn',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },
  {
    files: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
    },
  },
);
