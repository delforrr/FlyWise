import { proveedoresEtl } from './helpers/proveedores-etl.js';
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
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { PrismaModule } from '../src/infraestructura/postgres/prisma.module.js';
import { RedisModule } from '../src/infraestructura/redis/redis.module.js';
import { AeropuertosModule } from '../src/catalogo/aeropuertos/aeropuertos.module.js';
import { JwtAuthGuard } from '../src/common/seguridad/jwt-auth.guard.js';
import { RolesGuard } from '../src/common/seguridad/roles.guard.js';
import { ImportacionCatalogoService } from '../src/proveedores/catalogos/importacion-catalogo.service.js';
import { proveedoresImportacionCatalogo } from '../src/proveedores/catalogos/proveedores-catalogos.js';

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
        imports: [PrismaModule, RedisModule, AeropuertosModule],
        providers: [
          ...proveedoresEtl,
          ...proveedoresImportacionCatalogo,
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
      const etl = module.get(ImportacionCatalogoService);
      const api = request(app.getHttpServer());
      await etl.importar(
        'paises',
        catalogFile(archivoCatalogo('countries.csv')),
        undefined,
        { configuration: configuracionOurAirports('countries.csv') },
      );
      const importar = () =>
        etl.importar('aeropuertos', catalogFile(file), undefined, {
          configuration: configuracion,
        });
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
