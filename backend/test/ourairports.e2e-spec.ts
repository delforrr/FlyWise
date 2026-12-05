import { catalogFile } from './helpers/catalog-file.js';
import {
  archivoCatalogo,
  configuracionOurAirports,
} from './helpers/catalogo-sintetico.js';
import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { AdministracionAeropuertosController } from '../src/airports/administracion-aeropuertos.controller.js';
import { AirportsService } from '../src/airports/airports.service.js';
import { RedisModule } from '../src/infrastructure/redis/redis.module.js';
import { JwtAuthGuard } from '../src/auth/auth.guard.js';
import { ValidationPipe } from '@nestjs/common';
import { CatalogIdentitiesController } from '../src/etl/catalog-identities.controller.js';
import { ubicacionAeropuerto } from '../src/airports/ubicacion.js';
import { CatalogImportService } from '../src/etl/catalog-import.service.js';
import { PrismaService } from '../src/infrastructure/postgres/prisma.service.js';
import { createDatabase } from '../src/infrastructure/postgres/db.js';
import { crearAeropuertoFixture } from './helpers/esquema-fixture.js';

describe('OurAirports: ingesta de catálogo', () => {
  const db = createDatabase();
  afterAll(() => db.close());
  it('reconcilia aeropuertos existentes, protege ediciones y resuelve ambigüedades por HTTP', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'flywise-oa-'));
    const file = join(directory, 'airports.csv');
    const encabezado =
      'id,ident,type,name,latitude_deg,longitude_deg,iso_country,municipality,icao_code,iata_code';
    const sourceId = `fixture-${randomUUID()}`;
    const configuration = configuracionOurAirports('airports.csv');
    const rollback = new Error('rollback OurAirports');
    try {
      await db.transaction(async (tx) => {
        const module = await Test.createTestingModule({
          imports: [RedisModule],
          controllers: [
            AdministracionAeropuertosController,
            CatalogIdentitiesController,
          ],
          providers: [
            CatalogImportService,
            AirportsService,
            { provide: getQueueToken('etl-queue'), useValue: {} },
            {
              provide: PrismaService,
              useValue: {
                models: tx.orm.public,
                db: {
                  orm: tx.orm,
                  raw: tx.raw,
                  toSql: tx.toSql.bind(tx),
                  sql: tx.sql,
                  query: tx.query.bind(tx),
                  execute: tx.execute.bind(tx),
                  transaction: async <T>(
                    work: (inner: typeof tx) => Promise<T>,
                  ) => work(tx),
                },
              },
            },
          ],
        })
          .overrideGuard(JwtAuthGuard)
          .useValue({
            canActivate(context: import('@nestjs/common').ExecutionContext) {
              context
                .switchToHttp()
                .getRequest<{ user: { rol: string } }>().user = {
                rol: 'ADMIN',
              };
              return true;
            },
          })
          .compile();
        const app = module.createNestApplication();
        app.useGlobalPipes(
          new ValidationPipe({
            transform: true,
            whitelist: true,
            forbidNonWhitelisted: true,
          }),
        );
        await app.init();
        const api = request(app.getHttpServer() as Server);
        try {
          const service = module.get(CatalogImportService);
          await service.importCatalog(
            'paises',
            catalogFile(archivoCatalogo('countries.csv')),
            undefined,
            configuracionOurAirports('countries.csv'),
          );
          const country = await tx.orm.public.Pais.firstOrThrow({
            codigoIso: 'PG',
          });
          // Aeropuerto administrativo previo sin identidad OurAirports.
          const airport = await crearAeropuertoFixture(tx, {
            nombre: sourceId,
            paisId: country.id,
            icao: `9${randomUUID().slice(0, 3).toUpperCase()}`,
            iata: null,
            latitud: -6.1,
            longitud: 145,
            ubicacion: ubicacionAeropuerto(-6.1, 145),
          });
          await writeFile(
            file,
            `${encabezado}\n${sourceId},${airport.icao},large_airport,OurAirports fixture,-6,145,PG,Goroka,${airport.icao},\n`,
          );
          expect(
            await service.importCatalog(
              'aeropuertos',
              catalogFile(file),
              undefined,
              configuration,
            ),
          ).toMatchObject({ processed: 1, discarded: 0, inserted: 0 });
          expect(
            (
              await api
                .get(`/administracion/aeropuertos/${airport.id}`)
                .expect(200)
            ).body,
          ).toMatchObject({
            nombre: 'OurAirports fixture',
            latitud: -6,
            paisId: country.id,
          });

          // Una edición administrativa protege el registro frente a la reimportación.
          await api
            .patch(`/administracion/aeropuertos/${airport.id}`)
            .send({ nombre: 'Edición protegida' })
            .expect(200);
          await service.importCatalog(
            'aeropuertos',
            catalogFile(file),
            undefined,
            configuration,
          );
          expect(
            (
              await api
                .get(`/administracion/aeropuertos/${airport.id}`)
                .expect(200)
            ).body,
          ).toMatchObject({ nombre: 'Edición protegida' });

          // Dos aeropuertos con el mismo ICAO: la identidad queda pendiente hasta resolverla.
          await api
            .post('/administracion/aeropuertos')
            .send({
              nombre: 'Coincidencia ambigua OurAirports',
              paisId: country.id,
              icao: airport.icao,
              latitud: -6,
              longitud: 145,
            })
            .expect(201);
          const pendingId = `!${sourceId}`;
          await writeFile(
            file,
            `${encabezado}\n${pendingId},${airport.icao},large_airport,Pendiente OurAirports,-6,145,PG,Goroka,${airport.icao},\n`,
          );
          await service.importCatalog(
            'aeropuertos',
            catalogFile(file),
            undefined,
            configuration,
          );
          const pending = await api
            .get('/administracion/fuentes/identidades')
            .query({ busqueda: pendingId })
            .expect(200);
          expect((pending.body as { datos: unknown[] }).datos).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                proveedor: 'OurAirports',
                identificador: pendingId,
                aeropuertoId: null,
              }),
            ]),
          );
          await api
            .patch(
              `/administracion/fuentes/identidades/OurAirports/${encodeURIComponent(pendingId)}`,
            )
            .send({ aeropuertoId: airport.id })
            .expect(200);
          const resolved = await api
            .get('/administracion/fuentes/identidades')
            .query({ busqueda: pendingId })
            .expect(200);
          expect((resolved.body as { datos: unknown[] }).datos).not.toEqual(
            expect.arrayContaining([
              expect.objectContaining({ identificador: pendingId }),
            ]),
          );

          // Sin el país importado, la carga falla entera en lugar de inventar uno.
          await writeFile(
            file,
            `${encabezado}\n${sourceId}-xx,ZZZZ,large_airport,Sin país,1,1,XX,Nada,ZZZZ,\n`,
          );
          await expect(
            service.importCatalog(
              'aeropuertos',
              catalogFile(file),
              undefined,
              configuration,
            ),
          ).rejects.toThrow(/Importar países OurAirports/);
        } finally {
          await app.close();
        }
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await rm(directory, { recursive: true });
    }
  });
});
