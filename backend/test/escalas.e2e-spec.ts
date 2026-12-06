import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { OtpRepository } from '../src/operaciones/otp/infraestructura/otp.repository.js';
import { OtpService } from '../src/operaciones/otp/otp.service.js';
import { EscalasRepository } from '../src/operaciones/otp/infraestructura/escalas.repository.js';
import { EscalasService } from '../src/operaciones/otp/escalas.service.js';
import { crearOfertaFixture } from './helpers/oferta-fixture.js';
import { EscalasController } from '../src/operaciones/otp/escalas.controller.js';
import { crearAeropuertoFixture } from './helpers/esquema-fixture.js';

interface Conexion {
  escala: { iata: string };
  distanciaKm: number;
  tramos: { otp15: number | null; nivel: string }[];
  otp15Combinado: number | null;
}

describe('Conexiones con una escala por HTTP', () => {
  const db = createDatabase();
  afterAll(() => db.close());
  afterEach(() => jest.restoreAllMocks());

  it('lista A→X→B con vuelo directo en cada tramo, ordenadas por OTP combinado y sin desvíos excesivos', async () => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2099-11-15T12:00:00Z'));
    const rollback = new Error('rollback escalas');
    let app: INestApplication | undefined;
    try {
      await db.transaction(async (tx) => {
        // A y B sobre el ecuador; X1 y X2 en el camino, LEJ es un desvío y SOL no tiene X→B.
        const coordenadas: [string, string, number, number][] = [
          ['Origen escala', 'EA', 0, 0],
          ['Destino escala', 'EB', 0, 10],
          ['Escala uno', 'E1', 0.5, 5],
          ['Escala dos', 'E2', -0.5, 4],
          ['Escala lejana', 'EL', 20, 5],
          ['Escala sola', 'ES', 0, 3],
        ];
        const [a, b, x1, x2, lejos, sola] = await Promise.all(
          coordenadas.map(([nombre, iata, latitud, longitud]) =>
            crearAeropuertoFixture(tx, {
              nombre,
              iata,
              nombrePais: 'Argentina',
              latitud,
              longitud,
              ubicacion: ubicacionAeropuerto(latitud, longitud),
            }),
          ),
        );
        const directo = (origenId: string, destinoId: string, escalas = 0) =>
          crearOfertaFixture(tx, {
            origenId,
            destinoId,
            codigoAerolinea: 'ZZ',
            escalas,
          });
        for (const x of [x1, x2, lejos]) {
          await directo(a.id, x.id);
          await directo(x.id, b.id);
        }
        await directo(a.id, sola.id);
        // Una oferta con escalas no cuenta como tramo directo.
        await directo(sola.id, b.id, 1);
        const aerolinea = await tx.orm.public.Aerolinea.create({
          nombre: 'Escalas',
          iata: 'Z9',
        });
        const metrica = (
          origenId: string,
          destinoId: string,
          vuelosPuntuales: number,
        ) =>
          tx.orm.public.MetricaRuta.create({
            origenId,
            destinoId,
            periodo: '2099-10-01',
            aerolineaId: aerolinea.id,
            vuelosTotales: 100,
            vuelosPuntuales,
            fuentes: ['BTS'],
            actualizadoEn: '2099-11-01 00:00:00',
          });
        await metrica(a.id, x1.id, 90);
        await metrica(x1.id, b.id, 80);
        await metrica(a.id, x2.id, 95);
        await metrica(x2.id, b.id, 90);

        const module = await Test.createTestingModule({
          controllers: [EscalasController],
          providers: [
            EscalasService,
            EscalasRepository,
            OtpService,
            OtpRepository,
            {
              provide: PrismaService,
              useValue: {
                models: tx.orm.public,
                db: {
                  sql: tx.sql,
                  raw: tx.raw,
                  orm: tx.orm,
                  toSql: tx.toSql.bind(tx),
                  query: tx.query.bind(tx),
                },
              },
            },
          ],
        }).compile();
        app = module.createNestApplication();
        app.useGlobalPipes(
          new ValidationPipe({
            transform: true,
            whitelist: true,
            forbidNonWhitelisted: true,
          }),
        );
        await app.init();
        const api = request(app.getHttpServer() as Server);

        await api
          .get('/metricas/escalas')
          .query({ origenId: a.id, destinoId: b.id, limite: 50 })
          .expect(400);
        await api
          .get('/metricas/escalas')
          .query({ origenId: a.id, destinoId: a.id })
          .expect(400);

        const respuesta = await api
          .get('/metricas/escalas')
          .query({ origenId: a.id, destinoId: b.id });
        expect(respuesta.status).toBe(200);
        const body = respuesta.body as {
          periodo: string;
          conexiones: Conexion[];
        };
        expect(body.periodo).toBe('2099-10');
        expect(body.conexiones.map((c) => c.escala.iata)).toEqual(['E2', 'E1']);
        expect(body.conexiones[0].otp15Combinado).toBeCloseTo(85.5, 5);
        expect(body.conexiones[1].tramos.map((t) => t.otp15)).toEqual([90, 80]);
        expect(body.conexiones[1].distanciaKm).toBeGreaterThan(1100);
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await app?.close();
    }
  });
});
