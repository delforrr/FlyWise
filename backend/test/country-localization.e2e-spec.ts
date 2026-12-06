import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { RedisService } from '../src/infraestructura/redis/redis.service.js';
import { AeropuertosController } from '../src/catalogo/aeropuertos/aeropuertos.controller.js';
import { AeropuertosEscrituraRepository } from '../src/catalogo/aeropuertos/aeropuertos-escritura.repository.js';
import { AeropuertosRepository } from '../src/catalogo/aeropuertos/aeropuertos.repository.js';
import { AeropuertosService } from '../src/catalogo/aeropuertos/aeropuertos.service.js';
import { RutasController } from '../src/catalogo/rutas/rutas.controller.js';
import { proveedoresRutas } from '../src/catalogo/rutas/proveedores-rutas.js';
import { LecturaMapaService } from '../src/operaciones/otp/lectura-mapa.service.js';
import { OtpRepository } from '../src/operaciones/otp/infraestructura/otp.repository.js';
import { OtpService } from '../src/operaciones/otp/otp.service.js';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { crearOfertaFixture } from './helpers/oferta-fixture.js';
import { crearAeropuertoFixture } from './helpers/esquema-fixture.js';

describe('Country localization contracts (HTTP and PostgreSQL)', () => {
  const db = createDatabase();
  afterAll(() => db.close());

  it('exposes country ISO without replacing original names across airport and route queries', async () => {
    const rollback = new Error('rollback country localization fixtures');
    try {
      await db.transaction(async (tx) => {
        // El nombre del país viene de `paises`: único por prueba para no chocar con datos previos.
        const reinoUnido = `United Kingdom ${randomUUID()}`;
        const country = await tx.orm.public.Pais.create({
          nombre: reinoUnido,
          codigoIso: 'GB',
        });
        const origin = await crearAeropuertoFixture(tx, {
          nombre: 'Localization fixture origin',
          ciudad: 'London',
          paisId: country.id,
          iata: 'QVA',
          icao: 'ZQVA',
          latitud: 0,
          longitud: 0,
          ubicacion: ubicacionAeropuerto(0, 0),
        });
        const destination = await crearAeropuertoFixture(tx, {
          nombre: 'Localization fixture destination',
          ciudad: 'Original city',
          nombrePais: 'Original country',
          iata: 'QVB',
          icao: 'ZQVB',
          latitud: 1,
          longitud: 1,
          ubicacion: ubicacionAeropuerto(1, 1),
        });
        await crearOfertaFixture(tx, {
          origenId: origin.id,
          destinoId: destination.id,
          codigoAerolinea: 'T1',
        });
        const module = await Test.createTestingModule({
          controllers: [AeropuertosController, RutasController],
          providers: [
            AeropuertosService,
            AeropuertosRepository,
            AeropuertosEscrituraRepository,
            ...proveedoresRutas,
            LecturaMapaService,
            OtpService,
            OtpRepository,
            {
              provide: PrismaService,
              useValue: { models: tx.orm.public, db: tx },
            },
            {
              provide: RedisService,
              useValue: {
                get: () => Promise.resolve(null),
                set: () => Promise.resolve(),
              },
            },
          ],
        }).compile();
        const app = module.createNestApplication<INestApplication<Server>>();
        app.useGlobalPipes(
          new ValidationPipe({
            transform: true,
            whitelist: true,
            forbidNonWhitelisted: true,
          }),
        );
        await app.init();
        try {
          const http = request(app.getHttpServer());
          const byCode = await http
            .get('/aeropuertos/por-codigo/ZQVA')
            .expect(200);
          expect(byCode.body).toMatchObject({
            id: origin.id,
            nombrePais: reinoUnido,
            ciudad: 'London',
            codigoIsoPais: 'GB',
            cantidadRutas: 1,
          });
          const catalog = await http
            .get('/aeropuertos/catalogo')
            .query({ limit: 1000, offset: 0 })
            .expect(200);
          // La base descartable no trae el catálogo real: se verifica el contrato sobre los fixtures.
          expect((catalog.body as unknown[]).length).toBeLessThanOrEqual(1000);
          expect(catalog.body).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: origin.id,
                cantidadRutas: 1,
                codigoIsoPais: 'GB',
              }),
            ]),
          );
          const search = await http
            .get('/aeropuertos/buscar')
            .query({ q: 'ZQVA' })
            .expect(200);
          expect((search.body as unknown[])[0]).toMatchObject({
            id: origin.id,
            codigoIsoPais: 'GB',
          });
          const nearby = await http
            .get('/aeropuertos/cercanos')
            .query({ lat: 0, lng: 0, radiusKm: 200 })
            .expect(200);
          expect(nearby.body).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ id: origin.id, codigoIsoPais: 'GB' }),
              expect.objectContaining({
                id: destination.id,
                codigoIsoPais: null,
              }),
            ]),
          );
          const direct = await http
            .get('/rutas/directas')
            .query({ origen: 'ZQVA', destino: 'ZQVB' })
            .expect(200);
          expect(direct.body).toMatchObject({
            origen: { pais: reinoUnido, codigoIsoPais: 'GB' },
            destino: { pais: 'Original country', codigoIsoPais: null },
          });
          const arcs = await http
            .get('/rutas/explorar')
            .query({ origenId: origin.id, destinoId: destination.id })
            .expect(200);
          expect((arcs.body as { rutas: unknown[] }).rutas[0]).toMatchObject({
            origen: { id: origin.id, codigoIsoPais: 'GB' },
            destino: { id: destination.id, codigoIsoPais: null },
          });
        } finally {
          await app.close();
        }
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
  });
});
