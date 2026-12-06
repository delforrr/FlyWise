import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';

const SRC = resolve(process.cwd(), 'src');

async function lintear(archivo: string, codigo: string) {
  const { limitesDeImports } = await import('../eslint.config.mjs');
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [
      { languageOptions: { parser: tseslint.parser } },
      ...limitesDeImports,
    ],
  });
  const [resultado] = await eslint.lintText(codigo, {
    filePath: join(SRC, archivo),
  });
  // Un archivo que ninguna regla alcanza solo avisa que se ignora (ruleId null): no es una infracción.
  return resultado.messages
    .filter((m) => m.ruleId !== null || m.fatal)
    .map((m) => m.ruleId);
}

describe('Límites de imports por capa', () => {
  it.each([
    [
      'operaciones/otp/aplicacion/fixture.ts',
      "import { db } from '../../../infraestructura/postgres/db.js';",
    ],
    [
      'ingesta/aplicacion/fixture.ts',
      "import { Injectable } from '@nestjs/common';",
    ],
    [
      'operaciones/dominio/fixture.ts',
      "import { x } from '../../proveedores/anac/adaptador/anac.js';",
    ],
    [
      'proveedores/anac/adaptador/fixture.ts',
      "import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';",
    ],
    [
      'proveedores/anac/adaptador/fixture.ts',
      "import { OtpService } from '../../../operaciones/otp/otp.service.js';",
    ],
    [
      'proveedores/oag/adaptador/fixture.ts',
      "import { x } from '../../../operaciones/vuelos/infraestructura/observaciones.repository.js';",
    ],
    [
      'operaciones/otp/aplicacion/fixture.ts',
      "import { x } from '../otp.service.js';",
    ],
    [
      'proveedores/anac/adaptador/fixture.ts',
      "import { x } from '../../../ingesta/servicios/admision-operaciones.js';",
    ],
    [
      'ingesta/procesos/fixture.ts',
      "import { x } from '../../proveedores/bts/bts.service.js';",
    ],
    [
      'common/fixture.ts',
      "import { x } from '../proveedores/anac/adaptador/anac.js';",
    ],
    [
      'common/fixture.ts',
      "import { x } from '../infraestructura/postgres/db.js';",
    ],
    [
      'turismo/adaptador/fixture.ts',
      "import { x } from '../../catalogo/rutas/rutas.service.js';",
    ],
    [
      'turismo/adaptador/fixture.ts',
      "import { Injectable } from '@nestjs/common';",
    ],
    [
      'turismo/dominio/fixture.ts',
      "import { x } from '../adaptador/gdacs.js';",
    ],
    [
      'catalogo/rutas/fixture.service.ts',
      "import { x } from '../../turismo/destinos.service.js';",
    ],
    [
      'operaciones/otp/dominio/fixture.ts',
      "import { x } from '../../../turismo/dominio/eventos.js';",
    ],
    [
      'ingesta/procesos/fixture.ts',
      "import { x } from '../../turismo/dominio/eventos.js';",
    ],
    ['common/fixture.ts', "import { x } from '../turismo/dominio/eventos.js';"],
  ])('%s rechaza una infracción conocida', async (archivo, codigo) => {
    expect(await lintear(archivo, codigo)).toContain('no-restricted-imports');
  });

  it.each([
    [
      'catalogo/rutas/rutas.service.ts',
      "import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';",
    ],
    [
      'ingesta/procesos/fixture.controller.ts',
      "import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';",
    ],
    [
      'proveedores/oag/infraestructura/fixture.ts',
      "import { PrismaService } from '../../../infraestructura/postgres/prisma.service.js';",
    ],
    [
      'catalogo/compartido/fixture.ts',
      "import type { PrismaService } from '../../infraestructura/postgres/prisma.service.js';",
    ],
  ])(
    '%s no puede importar PrismaService fuera de un repository',
    async (archivo, codigo) => {
      expect(await lintear(archivo, codigo)).toContain(
        '@typescript-eslint/no-restricted-imports',
      );
    },
  );

  it.each([
    [
      'catalogo/rutas/rutas.repository.ts',
      "import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';",
    ],
    [
      'catalogo/rutas/rutas.module.ts',
      "import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';",
    ],
    [
      'catalogo/rutas/rutas.service.spec.ts',
      "import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';",
    ],
  ])('%s admite PrismaService', async (archivo, codigo) => {
    expect(await lintear(archivo, codigo)).toEqual([]);
  });

  it('los adaptadores no leen process.env', async () => {
    expect(
      await lintear(
        'proveedores/oag/adaptador/fixture.ts',
        'export const clave = process.env.OAG_KEY;',
      ),
    ).toContain('no-restricted-syntax');
  });

  it.each([
    [
      'proveedores/anac/adaptador/fixture.ts',
      "import { x } from '../../../operaciones/dominio/operacion.js';",
    ],
    [
      'proveedores/oag/adaptador/fixture.ts',
      "import { x } from '../../../ingesta/aplicacion/adaptador-operaciones.js';",
    ],
    [
      'operaciones/otp/aplicacion/fixture.ts',
      "import { x } from '../dominio/otp.js';",
    ],
    [
      'proveedores/anac/adaptador/fixture.ts',
      "import { x } from '../../comun/adaptador/fuente-http.js';",
    ],
    [
      'proveedores/anac/adaptador/fixture.ts',
      "import { x } from '../../../restore.js';",
    ],
    [
      'ingesta/procesos/fixture.ts',
      "import { x } from '../../proveedores/comun/adaptador/fuente-http.js';",
    ],
    [
      'turismo/adaptador/fixture.ts',
      "import { x } from '../dominio/eventos.js';",
    ],
    [
      'turismo/dominio/fixture.ts',
      "import { x } from '../../operaciones/otp/dominio/otp.js';",
    ],
    [
      'turismo/fixture.service.ts',
      "import { x } from '../operaciones/otp/otp.service.js';",
    ],
  ])('%s admite dependencias hacia dentro', async (archivo, codigo) => {
    expect(await lintear(archivo, codigo)).toEqual([]);
  });
});

function archivosTs(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? archivosTs(join(dir, e.name))
      : /\.ts$/.test(e.name) && !/\.spec\.ts$/.test(e.name)
        ? [join(dir, e.name)]
        : [],
  );
}

describe('Acceso a PrismaService', () => {
  it('todo archivo de producción que lo importa está en PRISMA_PERMITIDO', async () => {
    const importaPrisma = /^import\s[^;]*prisma\.service\.js';$/m;
    const infractores: string[] = [];
    for (const archivo of archivosTs(SRC)) {
      const texto = readFileSync(archivo, 'utf8');
      const importacion = importaPrisma.exec(texto)?.[0];
      if (!importacion) continue;
      const relativo = archivo.slice(SRC.length + 1);
      if ((await lintear(relativo, importacion)).length)
        infractores.push(relativo);
    }
    expect(infractores).toEqual([]);
  });
});

describe('Ciclos de imports', () => {
  it('no hay ciclos entre archivos de producción', () => {
    const archivos = archivosTs(SRC).filter((f) => !f.includes('generated'));
    const conocidos = new Set(archivos);
    const grafo = new Map<string, string[]>();
    for (const archivo of archivos) {
      const texto = readFileSync(archivo, 'utf8');
      const destinos = [...texto.matchAll(/from\s+'(\.{1,2}\/[^']+)\.js'/g)]
        .map(([, spec]) => resolve(dirname(archivo), spec) + '.ts')
        .filter((destino) => conocidos.has(destino));
      grafo.set(archivo, destinos);
    }
    const estado = new Map<string, 1 | 2>();
    const ciclos: string[] = [];
    const visitar = (nodo: string, ruta: string[]) => {
      estado.set(nodo, 1);
      for (const destino of grafo.get(nodo) ?? []) {
        if (estado.get(destino) === 1)
          ciclos.push(
            [...ruta, nodo, destino]
              .map((f) => f.slice(SRC.length + 1))
              .join(' -> '),
          );
        else if (!estado.has(destino)) visitar(destino, [...ruta, nodo]);
      }
      estado.set(nodo, 2);
    };
    for (const archivo of archivos)
      if (!estado.has(archivo)) visitar(archivo, []);
    expect(ciclos).toEqual([]);
  });
});
