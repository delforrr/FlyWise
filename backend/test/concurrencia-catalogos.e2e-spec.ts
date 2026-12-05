import { catalogFile } from './helpers/catalog-file.js';
import {
  archivoCatalogo,
  configuracionOurAirports,
} from './helpers/catalogo-sintetico.js';
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import type { Server } from 'node:http';
import { randomInt } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { disposableDatabase } from './helpers/disposable-database.js';
import { PrismaService } from '../src/infrastructure/postgres/prisma.service.js';
import { PrismaModule } from '../src/infrastructure/postgres/prisma.module.js';
import { RedisModule } from '../src/infrastructure/redis/redis.module.js';
import { AirportsModule } from '../src/airports/airports.module.js';
import { JwtAuthGuard, RolesGuard } from '../src/auth/auth.guard.js';
import { CatalogImportService } from '../src/etl/catalog-import.service.js';

describe('Administración e ingesta concurrentes (HTTP y PostgreSQL)', () => {
  const db = disposableDatabase();
  afterAll(() => db.close());

  it('actualiza ubicación por ingesta y conserva edición y archivo frente a importaciones concurrentes', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'flywise-concurrencia-'));
    const file = join(directory, 'airports.csv');
    const identificador = `concurrencia-${randomInt(900_000_000, 2_000_000_000)}`;
    const configuracion = configuracionOurAirports('airports.csv');
    let app: INestApplication<Server> | undefined;
    try {
      const module = await Test.createTestingModule({
        imports: [PrismaModule, RedisModule, AirportsModule],
        providers: [
          CatalogImportService,
          { provide: getQueueToken('etl-queue'), useValue: {} },
        ],
      })
        .overrideProvider(PrismaService)
        .useValue({ db, models: db.orm.public })
        .overrideGuard(JwtAuthGuard)
        .useValue({ canActivate: () => true })
        .overrideGuard(RolesGuard)
        .useValue({ canActivate: () => true })
        .compile();
      app = module.createNestApplication<INestApplication<Server>>();
      app.useGlobalPipes(
        new ValidationPipe({
          transform: true,
          whitelist: true,
          forbidNonWhitelisted: true,
        }),
      );
      await app.init();
      const etl = module.get(CatalogImportService);
      const api = request(app.getHttpServer());
      await etl.importCatalog(
        'paises',
        catalogFile(archivoCatalogo('countries.csv')),
        undefined,
        configuracionOurAirports('countries.csv'),
      );
      const importar = () =>
        etl.importCatalog(
          'aeropuertos',
          catalogFile(file),
          undefined,
          configuracion,
        );
      const source = (lat: number, lng: number) =>
        `id,type,name,latitude_deg,longitude_deg,iso_country,municipality,icao_code,iata_code\n${identificador},small_airport,Importado,${lat},${lng},AR,City,,\n`;
      await writeFile(file, source(90, 180));
      await importar();
      const { aeropuertoId } =
        await db.orm.public.IdentidadAeropuerto.firstOrThrow({
          proveedor: 'OurAirports',
          identificador,
        });
      const airport = await db.orm.public.Aeropuerto.firstOrThrow({
        id: aeropuertoId!,
      });
      const nearby = async (lat: number, lng: number) =>
        (
          await api
            .get('/aeropuertos/cercanos')
            .query({ lat, lng, radiusKm: 1 })
            .expect(200)
        ).body as { id: string }[];
      expect(await nearby(90, 180)).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: airport.id })]),
      );
      await writeFile(file, source(-90, -180));
      await importar();
      expect(await nearby(-90, -180)).toEqual(
        expect.arrayContaining([expect.objectContaining({ id: airport.id })]),
      );
      expect((await nearby(90, 180)).some((row) => row.id === airport.id)).toBe(
        false,
      );
      await Promise.all([
        api
          .patch(`/administracion/aeropuertos/${airport.id}`)
          .send({ nombre: 'Edición manual concurrente' })
          .expect(200),
        importar(),
      ]);
      await importar();
      expect(
        await db.orm.public.Aeropuerto.firstOrThrow({ id: airport.id }),
      ).toMatchObject({
        nombre: 'Edición manual concurrente',
        protegidoManualmente: true,
      });
      await Promise.all([
        api.delete(`/administracion/aeropuertos/${airport.id}`).expect(204),
        importar(),
      ]);
      await importar();
      expect(
        (await db.orm.public.Aeropuerto.firstOrThrow({ id: airport.id }))
          .archivadoEn,
      ).not.toBeNull();
      expect(
        (await nearby(-90, -180)).some((row) => row.id === airport.id),
      ).toBe(false);
    } finally {
      await app?.close();
      const identity = { proveedor: 'OurAirports' as const, identificador };
      await db.transaction(async (tx) => {
        const row = await tx.orm.public.IdentidadAeropuerto.first(identity);
        await tx.orm.public.IdentidadAeropuerto.where(identity).delete();
        if (row?.aeropuertoId)
          await tx.orm.public.Aeropuerto.where({
            id: row.aeropuertoId,
          }).delete();
      });
      await rm(directory, { recursive: true });
    }
  }, 30000);
});
