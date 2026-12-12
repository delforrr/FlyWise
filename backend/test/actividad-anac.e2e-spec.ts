import { Test } from '@nestjs/testing';
import { ValidationPipe, type ExecutionContext } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Readable } from 'node:stream';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { Queue } from 'bullmq';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { proveedoresEjecuciones } from '../src/ingesta/ejecuciones/ejecuciones.module.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { JwtAuthGuard } from '../src/common/seguridad/jwt-auth.guard.js';
import { AnacController } from '../src/proveedores/anac/anac.controller.js';
import { ActividadRepository } from '../src/proveedores/anac/infraestructura/actividad.repository.js';
import { RechazosAnacRepository } from '../src/proveedores/anac/infraestructura/correspondencias.repository.js';
import { AnacService } from '../src/proveedores/anac/anac.service.js';

import { fixture } from './helpers/actividad-anac-fixture.js';
import { servicioFixture } from './helpers/esquema-fixture.js';

describe('ANAC: movimientos y revisiones por HTTP', () => {
  const db = createDatabase();
  const queue = new Queue(`anac-test-${randomUUID()}`, {
    connection: {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
    },
  });
  afterAll(async () => {
    await queue.close();
    await db.close();
  });
  it('publica el mes atómicamente y distingue movimientos observados y conectividad', async () => {
    const rollback = new Error('rollback ANAC');
    let role = 'ADMIN';
    try {
      await db.transaction(async (tx) => {
        const module = await Test.createTestingModule({
          controllers: [AnacController],
          providers: [
            AnacService,
            ActividadRepository,
            RechazosAnacRepository,
            ...proveedoresEjecuciones,
            { provide: getQueueToken('actividad-queue'), useValue: queue },
            {
              provide: PrismaService,
              useValue: {
                models: tx.orm.public,
                db: {
                  orm: tx.orm,
                  sql: tx.sql,
                  raw: tx.raw,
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
            canActivate(ctx: ExecutionContext) {
              ctx.switchToHttp().getRequest<{ user: { rol: string } }>().user =
                { rol: role };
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
        try {
          const api = request(app.getHttpServer() as Server);
          const service = module.get(AnacService);
          const job = await tx.orm.public.Ejecucion.create({
            id: randomUUID(),
            servicioId: await servicioFixture(tx, 'ANAC'),
            estado: 'running',
            intento: 1,
            iniciadoEn: '2020-01-01 00:00:00',
          });
          await service.importar(
            Readable.from([fixture]),
            '2026-08',
            job.id,
            'https://datos.transporte.gob.ar/fixture.csv',
          );
          const result = (
            await api
              .get('/administracion/actividad-anac')
              .query({ periodo: '2026-08' })
              .expect(200)
          ).body as { datos: unknown[] };
          expect(result).toMatchObject({
            total: 31,
            resumen: [
              {
                clasificacion: 'Doméstico',
                movimientos: 31,
                despegues: 1,
                aterrizajes: 30,
              },
            ],
            cobertura: {
              estado: 'publicada',
              filasProcesadas: 31,
              filasDescartadas: 0,
            },
          });
          expect(result.datos).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                movimiento: 'ATERRIZAJE',
                origen: 'AER',
                destino: 'CBA',
                calidad: 'PROVISORIO',
              }),
            ]),
          );
          const connections = (
            await api
              .get('/administracion/actividad-anac/conectividad')
              .query({ periodo: '2026-08' })
              .expect(200)
          ).body;
          expect(connections).toMatchObject({
            datos: [
              {
                origen: 'AER',
                destino: 'CBA',
                movimientosSalida: 1,
              },
            ],
          });
          for (const [pagina, codigo] of [
            [1, 'AER'],
            [2, 'CBA'],
          ] as const) {
            const correspondencias = await api
              .get('/administracion/actividad-anac/correspondencias')
              .query({ periodo: '2026-08', limite: 1, pagina })
              .expect(200);
            expect(correspondencias.body).toMatchObject({
              datos: [{ codigo }],
              total: 2,
              pagina,
            });
          }
          // Rechazar todo vacía los pendientes del mes; restaurar los devuelve.
          const porEstado = async (estado: string) =>
            (
              await api
                .get('/administracion/actividad-anac/correspondencias')
                .query({ periodo: '2026-08', estado })
                .expect(200)
            ).body as { total: number; datos: { codigo: string }[] };
          const pendientes = await porEstado('pendiente');
          expect(pendientes.total).toBeGreaterThan(0);
          await api
            .patch(
              '/administracion/actividad-anac/correspondencias/rechazar-todo',
            )
            .send({ periodo: '2026-08' })
            .expect(200, { rechazadas: pendientes.total });
          expect(await porEstado('pendiente')).toMatchObject({ total: 0 });
          const rechazadas = await porEstado('rechazada');
          expect(rechazadas.total).toBe(pendientes.total);
          for (const { codigo } of rechazadas.datos)
            await api
              .patch('/administracion/actividad-anac/correspondencias/rechazo')
              .send({ codigo, rechazado: false })
              .expect(200);
          expect(await porEstado('pendiente')).toMatchObject({
            total: pendientes.total,
          });
          await api
            .patch('/administracion/actividad-anac/correspondencias/rechazo')
            .send({ codigo: 'NOEXISTE', rechazado: false })
            .expect(409);
          await api
            .get('/administracion/actividad-anac')
            .query({ periodo: '2026-13' })
            .expect(400);
          await api
            .get('/administracion/actividad-anac')
            .query({ periodo: '2026-08', limite: 101 })
            .expect(400);
          const failed = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'ANAC'),
            estado: 'running',
            intento: 1,
            iniciadoEn: '2020-01-01 00:00:00',
          });
          await expect(
            service.importar(
              Readable.from([fixture.replace(';0:01;', ';24:01;')]),
              '2026-08',
              failed.id,
              'https://datos.transporte.gob.ar/revision.csv',
            ),
          ).rejects.toThrow('filas rechazadas');
          const unchanged = (
            await api
              .get('/administracion/actividad-anac')
              .query({ periodo: '2026-08' })
              .expect(200)
          ).body;
          expect(unchanged).toMatchObject({
            total: 31,
            cobertura: { revisionId: job.id },
          });
          const revisions = (
            await api
              .get('/administracion/actividad-anac/revisiones')
              .query({ periodo: '2026-08' })
              .expect(200)
          ).body;
          expect(revisions).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: failed.id,
                estado: 'rechazada',
                filasDescartadas: 1,
              }),
            ]),
          );
          const revision = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'ANAC'),
            estado: 'running',
            intento: 1,
            iniciadoEn: '2020-01-01 00:00:00',
          });
          await service.importar(
            Readable.from([
              fixture
                .replace('Aerolinea Nombre', 'Aerolínea Nombre')
                .replace(
                  'Calidad dato',
                  'Aeronave;Matrícula;Pasajeros;PAX;Calidad dato',
                )
                .replace(
                  /;(PROVISORIO|DEFINITIVO)/g,
                  ';B738;LV-AAA;inválido;inválido;$1',
                ),
            ]),
            '2026-08',
            revision.id,
            'https://datos.transporte.gob.ar/revision.csv',
          );
          const revised = (
            await api
              .get('/administracion/actividad-anac')
              .query({ periodo: '2026-08' })
              .expect(200)
          ).body;
          expect(revised).toMatchObject({
            total: 31,
            resumen: [{ movimientos: 31, despegues: 1, aterrizajes: 30 }],
            cobertura: { revisionId: revision.id },
          });
          expect(revised).not.toHaveProperty('datos.0.aeronave');
          expect(revised).not.toHaveProperty('datos.0.matricula');
          expect(revised).not.toHaveProperty('datos.0.pasajeros');
          expect(revised).not.toHaveProperty('datos.0.pax');
          const truncated = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'ANAC'),
            estado: 'running',
            intento: 1,
            iniciadoEn: '2020-01-01 00:00:00',
          });
          const truncatedCsv = fixture
            .split('\n')
            .filter((row) => !row.startsWith('15/08/2026;'))
            .join('\n');
          await expect(
            service.importar(
              Readable.from([truncatedCsv]),
              '2026-08',
              truncated.id,
              'https://datos.transporte.gob.ar/truncado.csv',
            ),
          ).rejects.toThrow('no abarca todo el mes');
          await service.importar(
            Readable.from([truncatedCsv]),
            '2026-08',
            job.id,
            'https://datos.transporte.gob.ar/no-reemplazar.csv',
          );
          expect(
            (
              await api
                .get('/administracion/actividad-anac')
                .query({ periodo: '2026-08' })
                .expect(200)
            ).body,
          ).toMatchObject({
            cobertura: { revisionId: revision.id },
            total: 31,
          });
          expect(
            (
              await api
                .get('/administracion/actividad-anac/revisiones')
                .query({ periodo: '2026-08' })
                .expect(200)
            ).body,
          ).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: job.id,
                estado: 'publicada',
                vigente: false,
                filasProcesadas: 31,
                uri: 'https://datos.transporte.gob.ar/fixture.csv',
              }),
              expect.objectContaining({
                id: truncated.id,
                estado: 'rechazada',
                vigente: false,
              }),
            ]),
          );
          expect(await service.ejecuciones()).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: revision.id,
                estado: 'completed',
                filasProcesadas: 31,
                finalizadoEn: expect.any(String),
              }),
            ]),
          );
          const empty = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'ANAC'),
            estado: 'running',
            intento: 1,
            iniciadoEn: '2020-01-01 00:00:00',
          });
          await expect(
            service.importar(
              Readable.from([fixture]),
              '2025-01',
              empty.id,
              'https://datos.transporte.gob.ar/revision.csv',
            ),
          ).rejects.toThrow('no contiene movimientos');
          await api
            .patch('/administracion/actividad-anac/configuracion')
            .send({
              fichaUrl: 'https://localhost/archivo/anac',
              expresionCron: '0 5 20 * *',
              pausado: true,
            })
            .expect(400);
          await api
            .patch('/administracion/actividad-anac/configuracion')
            .send({
              fichaUrl:
                'https://datos.transporte.gob.ar/dataset/anac/archivo/recurso',
              expresionCron: '* * * * *',
              pausado: true,
            })
            .expect(400);
          await api
            .patch('/administracion/actividad-anac/configuracion')
            .send({
              fichaUrl:
                'https://datos.transporte.gob.ar/dataset/anac/archivo/recurso',
              expresionCron: '0 5 20 * *',
              zonaHoraria: 'Marte/Base',
              pausado: true,
            })
            .expect(400);
          await api
            .patch('/administracion/actividad-anac/configuracion')
            .send({
              fichaUrl:
                'https://datos.transporte.gob.ar/dataset/anac/archivo/recurso',
              expresionCron: '0 6 2 * *',
              zonaHoraria: 'America/Argentina/Buenos_Aires',
              nombre: 'ANAC mensual',
              pausado: true,
            })
            .expect(200);
          expect(
            (await api.get('/administracion/actividad-anac/configuracion'))
              .body,
          ).toMatchObject({
            expresionCron: '0 6 2 * *',
            zonaHoraria: 'America/Argentina/Buenos_Aires',
            nombre: 'ANAC mensual',
          });
          role = 'OPERATOR';
          await api
            .get('/administracion/actividad-anac')
            .query({ periodo: '2026-08' })
            .expect(403);
          await api
            .post('/administracion/actividad-anac/ejecutar')
            .send({ periodo: '2026-08' })
            .expect(403);
          throw rollback;
        } finally {
          await app.close();
        }
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
  }, 30000);
});
