import { PoliticaFuentes } from '../comun/adaptador/politica-fuentes.js';
import { catalogFile } from '../../../test/helpers/catalog-file.js';
import { ImportacionCatalogoService } from './importacion-catalogo.service.js';
import { ImportacionCatalogoRepository } from './infraestructura/importacion-catalogo.repository.js';
import {
  mockCollection,
  mockDatabase,
} from '../../../test/helpers/prisma-mock.js';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../infraestructura/postgres/prisma.service.js';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PipelineConfiguration } from '../../ingesta/aplicacion/configuracion-proceso.js';

describe('ImportacionCatalogoService', () => {
  let catalog: ImportacionCatalogoService;
  let prismaMock: {
    models: {
      Ejecucion: ReturnType<typeof mockCollection>;
      Aerolinea: ReturnType<typeof mockCollection>;
      Pais: ReturnType<typeof mockCollection>;
      Aeropuerto: ReturnType<typeof mockCollection>;
    };
    db: ReturnType<typeof mockDatabase>;
  };

  beforeEach(async () => {
    prismaMock = {
      models: {
        Ejecucion: mockCollection(),
        Aerolinea: mockCollection(),
        Pais: mockCollection(),
        Aeropuerto: mockCollection(),
      },
      db: mockDatabase(),
    };
    prismaMock.models.Ejecucion.create.mockResolvedValue({
      id: 'job-record-1',
    });
    prismaMock.models.Ejecucion.all.mockResolvedValue([
      { id: 'job-record-1', estado: 'completed' },
    ]);
    prismaMock.models.Aerolinea.createAndCount.mockResolvedValue(0);
    prismaMock.models.Pais.createAndCount.mockImplementation(
      (rows: unknown[]) => Promise.resolve(rows.length),
    );

    prismaMock.models.Aeropuerto.first.mockResolvedValue({ id: 'a-1' });
    prismaMock.db.query.mockResolvedValue([]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: PoliticaFuentes, useValue: {} },
        ImportacionCatalogoService,
        // Ejercita el service junto con su repositorio real sobre una base simulada.
        ImportacionCatalogoRepository,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    catalog = module.get(ImportacionCatalogoService);
  });

  it('should be defined', () => {
    expect(catalog).toBeDefined();
  });

  it('no lee la fuente de rutas si el catálogo no tiene aeropuertos', async () => {
    prismaMock.models.Aeropuerto.first.mockResolvedValue(null);
    await expect(
      catalog.importar('rutas', catalogFile('/missing/routes.dat')),
    ).rejects.toThrow(/Primero cargá países y aeropuertos/);
    expect(prismaMock.db.query).not.toHaveBeenCalled();
  });

  it.each(['aerolineas', 'rutas'] as const)(
    '%s rejects unreadable files instead of leaving an unhandled stream error',
    async (method) => {
      await expect(
        catalog.importar(
          method,
          catalogFile('/missing/flywise-audit-file.dat'),
        ),
      ).rejects.toThrow(/ENOENT/);
    },
  );

  it.each(['paises', 'aeropuertos'] as const)(
    'rechaza %s fuera de OurAirports antes de abrir la fuente',
    async (method) => {
      await expect(
        catalog.importar(
          method,
          catalogFile('/missing/flywise-audit-file.dat'),
        ),
      ).rejects.toThrow(/OurAirports/);
      expect(prismaMock.db.query).not.toHaveBeenCalled();
    },
  );

  it('aerolineas does not count duplicate rows as inserts', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'flywise-duplicates-'));
    try {
      const file = join(directory, 'catalog.dat');
      await writeFile(file, '1,Aerolinea,Alias,AR,ARG,Callsign,Argentina,Y');
      await expect(
        catalog.importar('aerolineas', catalogFile(file)),
      ).resolves.toEqual({
        total: 1,
        processed: 1,
        inserted: 0,
        discarded: 0,
        excluded: 0,
      });
      // Una consulta toma el bloqueo consultivo del catálogo y otra guarda el lote.
      expect(prismaMock.db.query).toHaveBeenCalledTimes(2);
    } finally {
      await rm(directory, { recursive: true });
    }
  });

  describe('Configured CSV mapping', () => {
    const configuration: PipelineConfiguration = {
      conexion: {
        tipoFuente: 'http_stream',
        urlEndpoint: 'https://raw.githubusercontent.com/catalog.csv',
        metodoHttp: 'GET',
        formatoDatos: 'csv',
        csvConCabecera: true,
        separadorCsv: ';',
      },
      mapeoEsquema: [
        {
          columnaOrigen: 'id',
          campoDestino: 'idOpenflights',
          transform: 'to_number',
        },
        {
          columnaOrigen: 'title',
          campoDestino: 'nombre',
          transform: 'uppercase',
        },
      ],
      configuracionProgramacion: {
        expresionCron: '',
        tamanoLote: 2000,
        tiempoLimiteSegundos: 300,
        maximoReintentos: 2,
      },
    };
    it.each([
      ['pais', '   '],
      ['iata', 'INVALID'],
      ['pais', ' \\N '],
    ])(
      'discards a required %s that normalizes to absence or a fallback',
      async (campo, value) => {
        const directory = await mkdtemp(join(tmpdir(), 'flywise-required-'));
        try {
          const file = join(directory, 'aerolineas.csv');
          await writeFile(file, `id;title;extra\n42;Aerolinea;${value}\n`);
          await expect(
            catalog.importar('aerolineas', catalogFile(file), undefined, {
              configuration: {
                ...configuration,
                mapeoEsquema: [
                  ...configuration.mapeoEsquema,
                  {
                    columnaOrigen: 'extra',
                    campoDestino: campo,
                    required: true,
                  },
                ],
              },
            }),
          ).resolves.toMatchObject({ total: 1, processed: 0, discarded: 1 });
        } finally {
          await rm(directory, { recursive: true });
        }
      },
    );
    it.each(['abc', 'Infinity'])(
      'discards non-finite numeric conversions before they can become a code: %s',
      async (value) => {
        const directory = await mkdtemp(
          join(tmpdir(), 'flywise-numeric-code-'),
        );
        try {
          const file = join(directory, 'aerolineas.csv');
          await writeFile(file, `id;title;code\n42;Aerolinea;${value}\n`);
          await expect(
            catalog.importar('aerolineas', catalogFile(file), undefined, {
              configuration: {
                ...configuration,
                mapeoEsquema: [
                  ...configuration.mapeoEsquema,
                  {
                    columnaOrigen: 'code',
                    campoDestino: 'iata',
                    transform: 'to_number',
                    required: true,
                  },
                ],
              },
            }),
          ).resolves.toMatchObject({ processed: 0, discarded: 1 });
        } finally {
          await rm(directory, { recursive: true });
        }
      },
    );
    it('uses native CSV quoting, header names and transformations without inventing optional codes', async () => {
      const directory = await mkdtemp(join(tmpdir(), 'flywise-mapping-'));
      try {
        const file = join(directory, 'aerolineas.csv');
        await writeFile(file, 'id;title\n2147480000;" a; b "\n');
        // La primera consulta es el bloqueo consultivo; la segunda, el lote guardado.
        prismaMock.db.query
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([{ inserted: true }]);
        await expect(
          catalog.importar('aerolineas', catalogFile(file), undefined, {
            configuration: configuration,
          }),
        ).resolves.toEqual({
          total: 1,
          processed: 1,
          inserted: 1,
          discarded: 0,
          excluded: 0,
        });
        const batch: unknown = JSON.parse(
          String(
            prismaMock.db.raw.sql.mock.calls.find(
              ([, value]) => typeof value === 'string' && value.startsWith('['),
            )?.[1],
          ),
        );
        expect(batch).toMatchObject([
          {
            idOpenflights: 2147480000,
            nombre: 'A; B',
            iata: null,
          },
        ]);
      } finally {
        await rm(directory, { recursive: true });
      }
    });
    it('rejects inherited property names as missing CSV columns', async () => {
      const directory = await mkdtemp(
        join(tmpdir(), 'flywise-inherited-column-'),
      );
      try {
        const file = join(directory, 'aerolineas.csv');
        await writeFile(file, 'id;title\n42;Aerolinea\n');
        await expect(
          catalog.importar('aerolineas', catalogFile(file), undefined, {
            configuration: {
              ...configuration,
              mapeoEsquema: configuration.mapeoEsquema.map((rule) =>
                rule.campoDestino === 'nombre'
                  ? { ...rule, columnaOrigen: 'toString' }
                  : rule,
              ),
            },
          }),
        ).rejects.toThrow(/columnas que no existen/);
      } finally {
        await rm(directory, { recursive: true });
      }
    });
    it('fails a wrong mapping before writing or classifying all rows as discarded', async () => {
      const directory = await mkdtemp(join(tmpdir(), 'flywise-mapping-'));
      try {
        const file = join(directory, 'aerolineas.csv');
        await writeFile(file, 'wrong;columns\n1;2\n');
        await expect(
          catalog.importar('aerolineas', catalogFile(file), undefined, {
            configuration: configuration,
          }),
        ).rejects.toThrow(/columnas/);
        expect(prismaMock.db.query).not.toHaveBeenCalled();
      } finally {
        await rm(directory, { recursive: true });
      }
    });
  });

  it('detiene la carga si falla algo que no sea la fila', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'flywise-error-'));
    try {
      const file = join(directory, 'airports.csv');
      await writeFile(file, 'id,type\n1,large_airport');
      // Un dataset que OurAirports no publica es un error de configuración, no de la fila.
      await expect(
        catalog.importar('aerolineas', catalogFile(file), undefined, {
          configuration: {
            conexion: {
              tipoFuente: 'http_stream',
              urlEndpoint: 'https://davidmegginson.github.io/airports.csv',
              metodoHttp: 'GET',
              formatoDatos: 'csv',
              csvConCabecera: true,
              proveedor: 'ourairports',
            },
            mapeoEsquema: [],
            configuracionProgramacion: {
              expresionCron: '',
              tamanoLote: 2000,
              tiempoLimiteSegundos: 300,
              maximoReintentos: 0,
            },
          },
        }),
      ).rejects.toThrow('sólo admite países y aeropuertos');
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});
