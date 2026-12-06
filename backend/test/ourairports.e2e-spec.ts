import { proveedoresEtl } from './helpers/proveedores-etl.js';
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
import { AeropuertosAdminController } from '../src/catalogo/aeropuertos/aeropuertos-admin.controller.js';
import { AeropuertosEscrituraRepository } from '../src/catalogo/aeropuertos/aeropuertos-escritura.repository.js';
import { AeropuertosRepository } from '../src/catalogo/aeropuertos/aeropuertos.repository.js';
import { AeropuertosService } from '../src/catalogo/aeropuertos/aeropuertos.service.js';
import { RedisModule } from '../src/infraestructura/redis/redis.module.js';
import { JwtAuthGuard } from '../src/common/seguridad/jwt-auth.guard.js';
import { ValidationPipe } from '@nestjs/common';
import { IdentidadesController } from '../src/proveedores/catalogos/identidades.controller.js';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { ImportacionCatalogoService } from '../src/proveedores/catalogos/importacion-catalogo.service.js';
import {
  proveedoresIdentidadesCatalogo,
  proveedoresImportacionCatalogo,
} from '../src/proveedores/catalogos/proveedores-catalogos.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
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
          controllers: [AeropuertosAdminController, IdentidadesController],
          providers: [
            ...proveedoresEtl,
            ...proveedoresImportacionCatalogo,
            ...proveedoresIdentidadesCatalogo,
            AeropuertosService,
            AeropuertosRepository,
            AeropuertosEscrituraRepository,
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
          const service = module.get(ImportacionCatalogoService);
          await service.importar(
            'paises',
            catalogFile(archivoCatalogo('countries.csv')),
            undefined,
            { configuration: configuracionOurAirports('countries.csv') },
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
            await service.importar(
              'aeropuertos',
              catalogFile(file),
              undefined,
              { configuration: configuration },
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
          await service.importar('aeropuertos', catalogFile(file), undefined, {
            configuration: configuration,
          });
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
          await service.importar('aeropuertos', catalogFile(file), undefined, {
            configuration: configuration,
          });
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
            service.importar('aeropuertos', catalogFile(file), undefined, {
              configuration: configuration,
            }),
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
