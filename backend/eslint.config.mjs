// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Grupos de negocio bajo src/. Dirección permitida:
// proveedores -> ingesta -> operaciones, catalogo -> common, infraestructura; acceso -> common.
// turismo es la capa de presentación de destinos: lee catalogo y operaciones y nadie lo importa.
const GRUPOS = 'acceso|catalogo|operaciones|ingesta|proveedores|turismo';
const FRAMEWORK =
  '^@nestjs/|^@prisma/|^(bullmq|ioredis|express|fastify|class-validator|class-transformer)(/|$)';
// Los adaptadores pueden lanzar las excepciones HTTP de @nestjs/common al validar fuentes (400 al administrador).
const FRAMEWORK_SIN_EXCEPCIONES =
  '^@nestjs/(?!common$)|^@prisma/|^(bullmq|ioredis|express|fastify|class-validator|class-transformer)(/|$)';
const TRANSPORTE = String.raw`\.(controller|processor|module|service|repository)(\.js)?$`;

/** Regla de imports prohibidos para las carpetas de dominio, aplicación y adaptadores. */
const sinImports = (regex, message) => ({
  'no-restricted-syntax': [
    'error',
    {
      selector: 'ImportExpression, TSImportEqualsDeclaration',
      message: 'Usar imports estáticos para verificar los límites del módulo.',
    },
    {
      selector: "MemberExpression[object.name='process'][property.name='env']",
      message:
        'La configuración llega por parámetro o ConfigService, no por process.env.',
    },
  ],
  'no-restricted-imports': ['error', { patterns: [{ regex, message }] }],
});

/**
 * Archivos que pueden importar PrismaService: el resto (controllers, services, helpers) delega la
 * I/O en un repository. Cada patrón es una excepción justificada; nada se resuelve con eslint-disable.
 */
export const PRISMA_PERMITIDO = [
  // Los repositories son los dueños de la I/O (y de las transacciones que abren).
  '**/*.repository.ts',
  // Los módulos Nest enlazan el proveedor.
  '**/*.module.ts',
  // El cliente de PostgreSQL y su módulo viven aquí.
  'src/infraestructura/postgres/**',
  // Adaptadores de puertos del dominio, con consultas propias sobre varias tablas.
  'src/proveedores/anac/infraestructura/consultas-actividad.ts',
  'src/operaciones/otp/infraestructura/lectura-contexto-ruta.ts',
  // Las pruebas arman el cliente simulado.
  '**/*.spec.ts',
];

/** Límites de imports por capa; la prueba src/limites-imports.spec.ts los ejercita con una infracción conocida. */
export const limitesDeImports = [
  {
    files: ['src/**/{dominio,aplicacion}/**/*.ts'],
    rules: sinImports(
      String.raw`(${FRAMEWORK}|(^|/)(adaptador|infraestructura|prisma|redis|dto)(/|$)|^(\.\./)+(proveedores|turismo)/|${TRANSPORTE})`,
      'Dominio y aplicación usan contratos propios, sin depender de infraestructura o transporte.',
    ),
  },
  {
    // Un adaptador traduce un protocolo externo: no conoce persistencia, transporte ni otros módulos.
    files: ['src/proveedores/*/adaptador/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: sinImports(
      String.raw`(${FRAMEWORK_SIN_EXCEPCIONES}|(^|/)(infraestructura|dto)(/|$)|^(\.\./)+(acceso|turismo|catalogo/(?!dominio/)|operaciones/(?!dominio/)|ingesta/(?!aplicacion/))|${TRANSPORTE})`,
      'Los adaptadores solo dependen de dominio, de los puertos de ingesta/aplicacion y de otros adaptadores.',
    ),
  },
  {
    // Los adaptadores de turismo traducen fuentes públicas (Wikimedia, GDACS): solo su dominio.
    files: ['src/turismo/adaptador/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: sinImports(
      String.raw`(${FRAMEWORK}|(^|/)(infraestructura|dto)(/|$)|^(\.\./)+(acceso|catalogo|operaciones|ingesta|proveedores)/|${TRANSPORTE})`,
      'Los adaptadores de turismo solo dependen de su dominio y de otros adaptadores.',
    ),
  },
  {
    // El resto de los grupos no conoce a turismo (las carpetas de arriba ya lo prohíben).
    files: [
      'src/{acceso,catalogo,operaciones,proveedores,infraestructura}/**/*.ts',
    ],
    ignores: [
      '**/*.spec.ts',
      'src/**/{dominio,aplicacion}/**',
      'src/proveedores/*/adaptador/**',
    ],
    // Solo el límite de imports: estas carpetas sí leen process.env (CLI, conexión a la base).
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: String.raw`^(\.\./)+turismo/`,
              message: 'Ningún grupo importa turismo: es la capa superior.',
            },
          ],
        },
      ],
    },
  },
  {
    // ingesta orquesta y no conoce a los proveedores: estos se registran en ella.
    // proveedores/comun es el kernel HTTP compartido (fuente-http, política de fuentes).
    files: ['src/ingesta/**/*.ts'],
    ignores: ['**/*.spec.ts', 'src/ingesta/aplicacion/**'],
    rules: sinImports(
      String.raw`^(\.\./)+(proveedores/(?!comun/)|turismo/)`,
      'ingesta no importa proveedores: se registran en RegistroEjecutores (solo proveedores/comun es compartido).',
    ),
  },
  {
    // Los controllers y services coordinan y aplican reglas: la I/O va en un repository.
    // Regla distinta de no-restricted-imports para no pisar los límites por capa de arriba.
    files: ['src/**/*.ts'],
    ignores: PRISMA_PERMITIDO,
    plugins: { '@typescript-eslint': tseslint.plugin },
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: String.raw`(^|/)prisma\.service(\.js)?$`,
              message:
                'PrismaService solo se usa en repositories: mover la consulta a un *.repository.ts.',
            },
          ],
        },
      ],
    },
  },
  {
    // common es transversal: no depende de ningún módulo de negocio ni de proveedores.
    files: ['src/common/**/*.ts'],
    ignores: ['**/*.spec.ts'],
    rules: sinImports(
      String.raw`(^(\.\./)+(infraestructura|${GRUPOS})/)`,
      'common no importa módulos de negocio ni infraestructura.',
    ),
  },
];

// Complejidad máxima de código de producción. Los archivos de DEUDA_COMPLEJIDAD
// la superan hoy: la lista solo puede achicarse (al dividir un archivo, se lo quita).
// Lo que queda es una sola función de SQL crudo de 72 líneas (resolveRouteBatch): partirla
// obligaría a trocear una consulta con CTE encadenadas sin ganar legibilidad.
const DEUDA_COMPLEJIDAD = [
  'src/proveedores/catalogos/infraestructura/catalogo.repository.ts',
];
const REGLAS_COMPLEJIDAD = {
  complexity: ['error', 10],
  'max-depth': ['error', 3],
  'max-params': ['error', 4],
  'max-lines-per-function': [
    'error',
    { max: 60, skipBlankLines: true, skipComments: true },
  ],
  'max-lines': [
    'error',
    { max: 400, skipBlankLines: true, skipComments: true },
  ],
};
const SIN_REGLAS_COMPLEJIDAD = Object.fromEntries(
  Object.keys(REGLAS_COMPLEJIDAD).map((regla) => [regla, 'off']),
);

export default tseslint.config(
  ...limitesDeImports,
  {
    ignores: ['eslint.config.mjs', 'src/infraestructura/postgres/generated/**'],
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
      sourceType: 'module',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',
      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['**/*.spec.ts', 'src/infraestructura/postgres/generated/**'],
    rules: REGLAS_COMPLEJIDAD,
  },
  { files: DEUDA_COMPLEJIDAD, rules: SIN_REGLAS_COMPLEJIDAD },
  {
    files: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
    },
  },
);
