import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { OtpController } from '../src/operaciones/otp/otp.controller.js';
import { proveedoresContextoRuta } from '../src/operaciones/otp/otp.module.js';
import { OtpRepository } from '../src/operaciones/otp/infraestructura/otp.repository.js';
import { OtpService } from '../src/operaciones/otp/otp.service.js';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import {
  crearAeropuertoFixture,
  servicioFixture,
} from './helpers/esquema-fixture.js';

describe('Contexto público de una ruta', () => {
  const db = createDatabase();
  afterAll(() => db.close());

  it('devuelve despegues del tramo e indicadores del aeropuerto para el mes pedido', async () => {
    const rollback = new Error('rollback contexto');
    try {
      await db.transaction(async (tx) => {
        const origen = await crearAeropuertoFixture(tx, {
          nombre: 'Origen prueba',
          nombrePais: 'Argentina',
          latitud: 0,
          longitud: 0,
          ubicacion: ubicacionAeropuerto(0, 0),
        });
        const destino = await crearAeropuertoFixture(tx, {
          nombre: 'Destino prueba',
          nombrePais: 'Argentina',
          icao: 'ZZZZ',
          latitud: 0,
          longitud: 0,
          ubicacion: ubicacionAeropuerto(0, 0),
        });
        const anac = await tx.orm.public.Ejecucion.create({
          servicioId: await servicioFixture(tx, 'ANAC'),
          periodo: '2026-10',
          estado: 'completed',
          iniciadoEn: '2026-11-01 10:00:00',
          finalizadoEn: '2026-11-01 11:00:00',
        });
        const eurocontrol = await tx.orm.public.Ejecucion.create({
          servicioId: await servicioFixture(tx, 'EUROCONTROL:stakeholder'),
          estado: 'completed',
          iniciadoEn: '2026-11-01 10:00:00',
          finalizadoEn: '2026-11-01 11:00:00',
        });
        // ANAC publica por mes y EUROCONTROL sin período: ambas lecturas parten de `publicaciones`.
        for (const [servicioId, periodoPublicado, ejecucionId] of [
          [anac.servicioId, '2026-10', anac.id],
          [eurocontrol.servicioId, null, eurocontrol.id],
        ] as const)
          await tx.orm.public.Publicacion.create({
            servicioId,
            periodo: periodoPublicado,
            ejecucionId,
            publicadoEn: '2026-11-01 11:00:00',
          });
        for (const [identificador, aeropuertoId] of [
          ['PRUEBA1', origen.id],
          ['PRUEBA2', destino.id],
        ]) {
          await tx.orm.public.IdentidadAeropuerto.create({
            proveedor: 'ANAC',
            identificador,
            aeropuertoId,
            observacion: {},
          });
        }
        for (const [numeroFila, movimiento, aeropuerto] of [
          [1, 'DESPEGUE', 'PRUEBA1'],
          [2, 'ATERRIZAJE', 'PRUEBA2'],
        ] as const) {
          await tx.orm.public.MovimientoAeropuerto.create({
            ejecucionId: anac.id,
            numeroFila,
            movimiento,
            aeropuerto,
            fechaUtc: '2026-10-10 12:00:00',
            origen: 'PRUEBA1',
            destino: 'PRUEBA2',
            operador: '',
            clase: '',
            clasificacion: '',
            calidad: '',
          });
        }
        await tx.orm.public.IndicadorExterno.create({
          ejecucionId: eurocontrol.id,
          ambito: 'AIRPORT',
          entidad: 'ZZZZ',
          nombre: 'Destino prueba',
          granularidad: 'WK',
          desde: '2026-10-14',
          hasta: '2026-10-20',
          valores: { ARR_PUN: 0.82 },
        });
        const module = await Test.createTestingModule({
          controllers: [OtpController],
          providers: [
            OtpService,
            OtpRepository,
            ...proveedoresContextoRuta,
            {
              provide: PrismaService,
              useValue: {
                db: {
                  orm: tx.orm,
                  sql: tx.sql,
                  raw: tx.raw,
                  query: tx.query.bind(tx),
                },
              },
            },
          ],
        }).compile();
        const app = module.createNestApplication();
        app.useGlobalPipes(
          new ValidationPipe({
            transform: true,
            whitelist: true,
            forbidNonWhitelisted: true,
          }),
        );
        try {
          await app.init();
          const api = request(app.getHttpServer() as Server);
          const path = '/metricas/mapa/contexto';
          const query = {
            origenId: origen.id,
            destinoId: destino.id,
            periodo: '2026-10',
          };
          await api
            .get(path)
            .query(query)
            .expect(200, {
              actividad: {
                periodo: '2026-10',
                despegues: 1,
                promedioDiario: 0,
                operadores: [{ nombre: '', despegues: 1 }],
              },
              indicadores: [
                {
                  aeropuerto: 'ZZZZ',
                  desde: '2026-10-14',
                  hasta: '2026-10-20',
                  puntualidadLlegada: 82,
                  nombre: 'Destino prueba',
                  puntualidadSalida: null,
                  llegadasPorDia: null,
                  programacionOperada: null,
                },
              ],
            });
          // Sin datos de ese mes, cada fuente informa lo último que publicó.
          await api
            .get(path)
            .query({ ...query, periodo: '2026-09' })
            .expect(200)
            .expect(({ body }: { body: { actividad: object } }) =>
              expect(body.actividad).toMatchObject({ periodo: '2026-10' }),
            );
          await api
            .get(path)
            .query({ ...query, origenId: destino.id, destinoId: origen.id })
            .expect(200)
            .expect(({ body }: { body: { actividad: unknown } }) =>
              expect(body.actividad).toBeNull(),
            );
          await api
            .get(path)
            .query({ ...query, origenId: 'inválido' })
            .expect(400);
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
