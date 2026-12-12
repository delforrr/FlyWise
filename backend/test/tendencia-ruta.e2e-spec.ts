import { jest } from '@jest/globals';
import { Test } from '@nestjs/testing';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { TendenciaRutaController } from '../src/operaciones/otp/tendencia-ruta.controller.js';
import { TendenciaRutaRepository } from '../src/operaciones/otp/infraestructura/tendencia-ruta.repository.js';
import { TendenciaRutaService } from '../src/operaciones/otp/tendencia-ruta.service.js';
import { crearAeropuertoFixture } from './helpers/esquema-fixture.js';

interface Punto {
  periodo: string;
  vuelos: number;
  otp15: number | null;
}
interface Serie {
  aerolinea: string | null;
  puntos: Punto[];
}

describe('Tendencia mensual de un par por HTTP', () => {
  const db = createDatabase();
  afterAll(() => db.close());
  afterEach(() => jest.restoreAllMocks());

  it('devuelve doce meses por aerolínea y del par, sin métricas sin publicar ni fuera de la ventana', async () => {
    // Ventana: de 2098-11 a 2099-10 (doce meses cerrados en Buenos Aires).
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2099-11-15T12:00:00Z'));
    const rollback = new Error('rollback tendencia');
    let app: INestApplication | undefined;
    try {
      await db.transaction(async (tx) => {
        const [origen, destino] = await Promise.all(
          ['Origen tendencia', 'Destino tendencia'].map((nombre) =>
            crearAeropuertoFixture(tx, {
              nombre,
              nombrePais: 'Argentina',
              latitud: 0,
              longitud: 0,
              ubicacion: ubicacionAeropuerto(0, 0),
            }),
          ),
        );
        const [ar, aa] = await Promise.all(
          [
            { nombre: 'Aerolínea tendencia A', iata: 'T1' },
            { nombre: 'Aerolínea tendencia B', iata: 'T2' },
          ].map((datos) => tx.orm.public.Aerolinea.create(datos)),
        );
        const par = { origenId: origen.id, destinoId: destino.id };
        const metrica = (
          periodo: string,
          aerolineaId: string,
          vuelosPuntuales: number,
          actualizadoEn: string | null = '2099-11-01 00:00:00',
        ) =>
          tx.orm.public.MetricaRuta.create({
            ...par,
            periodo,
            aerolineaId,
            vuelosTotales: 100,
            vuelosPuntuales,
            fuentes: ['BTS'],
            actualizadoEn,
          });
        await metrica('2099-09-01', ar.id, 90);
        await metrica('2099-09-01', aa.id, 50);
        await metrica('2099-10-01', ar.id, 70);
        // Fuera de la ventana y sin publicar: no deben aparecer.
        await metrica('2098-10-01', ar.id, 10);
        await metrica('2099-08-01', aa.id, 10, null);

        const module = await Test.createTestingModule({
          controllers: [TendenciaRutaController],
          providers: [
            TendenciaRutaService,
            TendenciaRutaRepository,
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
          .get('/metricas/tendencia')
          .query({ origenId: 'no-es-uuid', destinoId: destino.id })
          .expect(400);

        const respuesta = await api.get('/metricas/tendencia').query(par);
        expect(respuesta.status).toBe(200);
        const { body } = respuesta as {
          body: { periodos: string[]; series: Serie[] };
        };
        expect(body.periodos).toHaveLength(12);
        expect(body.periodos[0]).toBe('2098-11');
        expect(body.periodos[11]).toBe('2099-10');
        const serie = (aerolinea: string | null) =>
          body.series.find((s) => s.aerolinea === aerolinea)!;
        const mes = (s: Serie, periodo: string) =>
          s.puntos.find((p) => p.periodo === periodo)!;

        expect(body.series.map((s) => s.aerolinea)).toEqual([null, 'T1', 'T2']);
        expect(mes(serie(null), '2099-09')).toMatchObject({
          vuelos: 200,
          otp15: 70,
        });
        expect(mes(serie('T1'), '2099-10').otp15).toBe(70);
        expect(mes(serie('T2'), '2099-10').otp15).toBeNull();
        expect(mes(serie('T2'), '2099-08').otp15).toBeNull();
        expect(serie('T1').puntos.every((p) => p.periodo >= '2098-11')).toBe(
          true,
        );
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await app?.close();
    }
  });
});
