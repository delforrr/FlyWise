import { catalogFile } from './helpers/catalog-file.js';
import { ubicacionAeropuerto } from '../src/airports/ubicacion.js';
import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  createDatabase,
  type Transaction,
} from '../src/infrastructure/postgres/db.js';
import { PrismaService } from '../src/infrastructure/postgres/prisma.service.js';
import { CatalogImportService } from '../src/etl/catalog-import.service.js';
import { AirlinesService } from '../src/airlines/airlines.service.js';
import { AirlinesController } from '../src/airlines/airlines.controller.js';
import { AirportsService } from '../src/airports/airports.service.js';
import { RedisService } from '../src/infrastructure/redis/redis.service.js';
import { AirportsController } from '../src/airports/airports.controller.js';
import request from 'supertest';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { paisFixture, servicioFixture } from './helpers/esquema-fixture.js';

describe('Data validation regressions (PostgreSQL)', () => {
  const db = createDatabase();
  afterAll(() => db.close());
  async function isolated(work: (tx: Transaction) => Promise<void>) {
    const rollback = new Error('rollback validation fixtures');
    try {
      await db.transaction(async (tx) => {
        await work(tx);
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
  }
  async function importer(tx: Transaction) {
    const module = await Test.createTestingModule({
      providers: [
        CatalogImportService,
        { provide: getQueueToken('etl-queue'), useValue: {} },
        {
          provide: PrismaService,
          useValue: {
            models: tx.orm.public,
            db: {
              orm: tx.orm,
              raw: tx.raw,
              query: tx.query.bind(tx),
              execute: tx.execute.bind(tx),
              transaction: async <T>(
                work: (inner: Transaction) => Promise<T>,
              ) => work(tx),
            },
          },
        },
      ],
    }).compile();
    return module.get(CatalogImportService);
  }
  it('returns 409 over HTTP for ambiguous airport and aerolinea codes', async () => {
    await isolated(async (tx) => {
      await tx.orm.public.Aerolinea.createAndCount([
        { nombre: 'Historical one', iata: 'ZZ' },
        { nombre: 'Historical two', iata: 'ZZ' },
      ]);
      const paisId = await paisFixture(tx, 'Test');
      await tx.orm.public.Aeropuerto.createAndCount([
        {
          nombre: 'Historical one',
          iata: 'ZZZ',
          paisId,
          latitud: 0,
          longitud: 0,
          ubicacion: ubicacionAeropuerto(0, 0),
        },
        {
          nombre: 'Historical two',
          iata: 'ZZZ',
          paisId,
          latitud: 1,
          longitud: 1,
          ubicacion: ubicacionAeropuerto(1, 1),
        },
      ]);
      const module = await Test.createTestingModule({
        controllers: [AirlinesController, AirportsController],
        providers: [
          AirlinesService,
          AirportsService,
          {
            provide: RedisService,
            useValue: {
              get: () => Promise.resolve(null),
              set: () => Promise.resolve(),
            },
          },
          {
            provide: PrismaService,
            useValue: { models: tx.orm.public, db: tx },
          },
        ],
      }).compile();
      const app = module.createNestApplication<INestApplication<Server>>();
      await app.init();
      try {
        await request(app.getHttpServer())
          .get('/aerolineas/por-codigo/ZZ')
          .expect(409);
        await request(app.getHttpServer())
          .get('/aeropuertos/por-codigo/ZZZ')
          .expect(409);
      } finally {
        await app.close();
      }
    });
  });
  it('preserves stored codes on malformed updates, but clears explicitly missing codes', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'flywise-code-update-'));
    try {
      await isolated(async (tx) => {
        const service = await importer(tx);
        const file = join(directory, 'airlines.dat');
        const input = (iata: string, icao: string) =>
          `2147483001,Preserved aerolinea,Alias,${iata},${icao},Callsign,Argentina,Y\n`;
        const stored = () =>
          tx.orm.public.Aerolinea.where((aerolinea) =>
            aerolinea.identidades.some({
              proveedor: 'OpenFlights',
              identificador: '2147483001',
            }),
          ).first();
        await writeFile(file, input('ZZ', 'ZZZ'));
        await service.importCatalog('aerolineas', catalogFile(file));
        await writeFile(file, input('INVALID', 'INVALID'));
        await service.importCatalog('aerolineas', catalogFile(file));
        expect(await stored()).toMatchObject({ iata: 'ZZ', icao: 'ZZZ' });
        await writeFile(file, input('\\N', '\\N'));
        await service.importCatalog('aerolineas', catalogFile(file));
        expect(await stored()).toMatchObject({ iata: null, icao: null });
      });
    } finally {
      await rm(directory, { recursive: true });
    }
  });
  it('rejects a required optional code after normalization and records its motivo', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'flywise-required-e2e-'));
    try {
      const file = join(directory, 'aerolineas.csv');
      await writeFile(file, 'id,nombre,iata\n7,Required fixture,INVALID\n');
      await isolated(async (tx) => {
        const service = await importer(tx);
        const job = await tx.orm.public.Ejecucion.create({
          servicioId: await servicioFixture(tx, 'aerolineas'),
          estado: 'running',
        });
        const result = await service.importCatalog(
          'aerolineas',
          catalogFile(file),
          job.id,
          {
            conexion: {
              tipoFuente: 'http_stream',
              metodoHttp: 'GET',
              formatoDatos: 'csv',
              csvConCabecera: true,
              urlEndpoint: 'https://raw.githubusercontent.com/fixture',
            },
            mapeoEsquema: [
              {
                columnaOrigen: 'id',
                campoDestino: 'idOpenflights',
                transform: 'to_number',
              },
              { columnaOrigen: 'nombre', campoDestino: 'nombre' },
              { columnaOrigen: 'iata', campoDestino: 'iata', required: true },
            ],
            configuracionProgramacion: {
              expresionCron: '',
              tamanoLote: 1000,
              tiempoLimiteSegundos: 30,
              maximoReintentos: 0,
            },
          },
        );
        expect(result).toMatchObject({ processed: 0, discarded: 1 });
        expect(
          await tx.orm.public.Aerolinea.first({ nombre: 'Required fixture' }),
        ).toBeNull();
        expect(
          await tx.orm.public.MuestraDescartada.where({
            ejecucionId: job.id,
          }).first(),
        ).toMatchObject({
          campo: 'iata',
          motivo: 'iata: obligatorio o inválido',
        });
      });
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});
