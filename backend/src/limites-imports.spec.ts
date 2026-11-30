import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { ESLint } from 'eslint';
import tseslint from 'typescript-eslint';

const SRC = resolve(process.cwd(), 'src');

async function lintear(archivo: string, codigo: string) {
  const { limitesDeImports } = (await import('../eslint.config.mjs')) as {
    limitesDeImports: unknown[];
  };
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [
      { languageOptions: { parser: tseslint.parser } },
      ...(limitesDeImports as object[]),
    ] as never,
  });
  const [resultado] = await eslint.lintText(codigo, {
    filePath: join(SRC, archivo),
  });
  return resultado.messages.map((m) => m.ruleId);
}

describe('Límites de imports por capa', () => {
  it.each([
    [
      'metrics/application/fixture.ts',
      "import { db } from '../../infrastructure/postgres/db.js';",
    ],
    [
      'ingestion/application/fixture.ts',
      "import { Injectable } from '@nestjs/common';",
    ],
    [
      'entities/vuelos/domain/fixture.ts',
      "import { x } from '../../../adapters/anac/anac.js';",
    ],
    [
      'adapters/anac/fixture.ts',
      "import { PrismaService } from '../../infrastructure/postgres/prisma.service.js';",
    ],
    [
      'adapters/anac/fixture.ts',
      "import { MetricsService } from '../../metrics/metrics.service.js';",
    ],
    [
      'adapters/oag/fixture.ts',
      "import { x } from '../../vuelos/observaciones.store.js';",
    ],
    [
      'metrics/application/fixture.ts',
      "import { x } from '../metrics.service.js';",
    ],
    [
      'adapters/anac/fixture.ts',
      "import { x } from '../../ingestion/infrastructure/admision-operaciones.js';",
    ],
    ['common/fixture.ts', "import { x } from '../adapters/anac/anac.js';"],
  ])('%s rechaza una infracción conocida', async (archivo, codigo) => {
    expect(await lintear(archivo, codigo)).toContain('no-restricted-imports');
  });

  it.each([
    [
      'adapters/anac/fixture.ts',
      "import { x } from '../../entities/vuelos/domain/operacion.js';",
    ],
    [
      'adapters/oag/fixture.ts',
      "import { x } from '../../ingestion/application/adaptador-operaciones.js';",
    ],
    ['metrics/application/fixture.ts', "import { x } from '../domain/otp.js';"],
    ['adapters/anac/fixture.ts', "import { x } from '../../restore.js';"],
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
