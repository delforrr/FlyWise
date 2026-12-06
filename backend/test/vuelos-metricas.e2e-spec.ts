import { Test } from '@nestjs/testing';
import type { ExecutionContext } from '@nestjs/common';
import type { Server } from 'node:http';
import request from 'supertest';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { JwtAuthGuard } from '../src/common/seguridad/jwt-auth.guard.js';
import { VuelosController } from '../src/operaciones/vuelos/vuelos.controller.js';
import { VuelosRepository } from '../src/operaciones/vuelos/infraestructura/vuelos.repository.js';
import { VuelosService } from '../src/operaciones/vuelos/vuelos.service.js';
import { ConsultaOperacionesService } from '../src/operaciones/vuelos/consulta-operaciones.service.js';
import { OtpController } from '../src/operaciones/otp/otp.controller.js';
import { proveedoresContextoRuta } from '../src/operaciones/otp/otp.module.js';
import { marcarPendiente } from './helpers/marcar-pendiente.js';
import { publicarPoblacionesCandidatas } from '../src/operaciones/otp/infraestructura/poblaciones-candidatas.repository.js';
import { crearValidationPipe } from '../src/common/validacion/validation-pipe.js';
import { OtpRepository } from '../src/operaciones/otp/infraestructura/otp.repository.js';
import { OtpService } from '../src/operaciones/otp/otp.service.js';
import { OtpProcessor } from '../src/operaciones/otp/otp.processor.js';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import type { Operacion } from '../src/operaciones/dominio/operacion.js';
import {
  crearAeropuertoFixture,
  servicioFixture,
} from './helpers/esquema-fixture.js';

function cuerpo<T>(respuesta: { body: unknown }): T {
  return respuesta.body as T;
}
type VueloHttp = { id: string; numeroVuelo: string };
type PaginaHttp<T> = { datos: T[]; total: number };

describe('Operaciones y OTP mensual de solo lectura por HTTP', () => {
  const db = createDatabase();
  afterAll(() => db.close());
  it('lee operaciones y métricas sin rutas de escritura, para ADMIN y OPERATOR', async () => {
    const rollback = new Error('rollback vuelos');
    try {
      await db.transaction(async (tx) => {
        const [origen, destino] = await Promise.all(
          ['Origen fixture 03', 'Destino fixture 03'].map((nombre) =>
            crearAeropuertoFixture(tx, {
              nombre,
              nombrePais: 'Argentina',
              latitud: 0,
              longitud: 0,
              ubicacion: ubicacionAeropuerto(0, 0),
            }),
          ),
        );
        const airline = await tx.orm.public.Aerolinea.create({
          nombre: 'Operador fixture 03',
        });
        const ruta = { origenId: origen.id, destinoId: destino.id };
        const base = {
          ...ruta,
          aerolineaId: airline.id,
          fechaVuelo: '2020-01-04',
          numeroVuelo: 'FW1',
          estado: 'ARRIVED' as const,
          demoraLlegadaMinutos: 15,
        };
        let rol: string | undefined = 'ADMIN';
        const module = await Test.createTestingModule({
          controllers: [VuelosController, OtpController],
          providers: [
            VuelosService,
            VuelosRepository,
            ConsultaOperacionesService,
            OtpService,
            OtpRepository,
            ...proveedoresContextoRuta,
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
            canActivate(context: ExecutionContext) {
              context
                .switchToHttp()
                .getRequest<{ user?: { rol: string; id: string } }>().user = rol
                ? { rol, id: 'fixture-actor' }
                : undefined;
              return true;
            },
          })
          .compile();
        const app = module.createNestApplication();
        app.useGlobalPipes(crearValidationPipe());
        await app.init();
        const api = request(app.getHttpServer() as Server);
        const vuelos = '/administracion/vuelos';
        const metricas = '/metricas/rutas';
        // Toda operación pertenece a una ejecución: las sembradas cuelgan de una ingesta BTS.
        const ingesta = await tx.orm.public.Ejecucion.create({
          servicioId: await servicioFixture(tx, 'BTS'),
          estado: 'completed',
          iniciadoEn: '2020-04-01 00:00:00',
          finalizadoEn: '2020-04-01 00:10:00',
        });
        const sembrar = async (datos: Partial<Operacion>) => {
          const vuelo = await tx.orm.public.Vuelo.create({
            ...base,
            ...datos,
            idRegistroFuente: randomUUID(),
            ejecucionId: ingesta.id,
          });
          await marcarPendiente(tx, { ...base, ...datos });
          return vuelo;
        };
        // Publica el mes con la autoridad de la ingesta, como al cerrar una carga BTS.
        const publicar = (periodo: string) =>
          publicarPoblacionesCandidatas(
            tx,
            { periodo, ejecucionId: ingesta.id, fuente: 'BTS' },
            () => true,
          );
        const nombreCola = `metricas-test-${randomUUID()}`;
        const connection = {
          host: process.env.REDIS_HOST ?? 'localhost',
          port: Number(process.env.REDIS_PORT ?? 6379),
        };
        const cola = new Queue(nombreCola, { connection });
        const eventos = new QueueEvents(nombreCola, { connection });
        const processor = new OtpProcessor(module.get(OtpService), cola);
        const worker = new Worker(nombreCola, () => processor.process(), {
          connection,
        });
        const recalcular = async () => {
          const job = await cola.add('recalcular', {});
          await job.waitUntilFinished(eventos, 15000);
        };
        const detalle = async (id: string) =>
          cuerpo<Record<string, unknown> & { metrica: unknown }>(
            await api.get(`${vuelos}/${id}`).expect(200),
          );
        try {
          await eventos.waitUntilReady();
          const vigente = await sembrar({});
          await sembrar({ numeroVuelo: 'FW2', demoraLlegadaMinutos: 40 });
          expect((await detalle(vigente.id)).metrica).toMatchObject({
            pendiente: true,
            actualizadoEn: null,
          });
          await publicar('2020-01');
          // Con autoridad externa vigente, el recálculo solo limpia la marca.
          await recalcular();

          // Lectura unificada: la operación trae su métrica mensual publicada.
          const leida = await detalle(vigente.id);
          expect(leida).toMatchObject({
            numeroVuelo: 'FW1',
            fuente: 'BTS',
            origen: { id: origen.id },
            metrica: {
              vuelosTotales: 2,
              vuelosPuntuales: 1,
              otp15: 50,
              pendiente: false,
              errorActualizacion: null,
              fuentes: ['BTS'],
            },
          });
          for (const campo of [
            'version',
            'protegidoManualmente',
            'archivadoEn',
            'ultimaObservacion',
          ])
            expect(leida).not.toHaveProperty(campo);

          const enero = cuerpo<PaginaHttp<VueloHttp>>(
            await api
              .get(vuelos)
              .query({ periodo: '2020-01', ...ruta })
              .expect(200),
          );
          expect(enero.total).toBe(2);

          // Sin escritura de operaciones ni métricas, ni historial individual.
          const path = `${vuelos}/${vigente.id}`;
          await api.post(vuelos).send(base).expect(404);
          await api.patch(path).send({ version: 1 }).expect(404);
          await api.delete(path).expect(404);
          for (const accion of ['archivar', 'restaurar', 'restablecer-fuente'])
            await api
              .post(`${path}/${accion}`)
              .send({ version: 1 })
              .expect(404);
          await api.get(`${path}/historial`).expect(404);
          await api.get('/administracion/metricas/rutas').expect(404);
          await api.patch(metricas).send({ otp15: 100 }).expect(404);

          // La ingesta sigue siendo la entrada de operaciones.
          const job = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'BTS'),
            estado: 'pending',
          });
          const horarios = {
            salidaProgramadaUtc: '2020-02-05T13:00:00.000Z',
            salidaRealUtc: null,
            llegadaProgramadaUtc: null,
            llegadaRealUtc: null,
            desfaseOrigenMinutos: -180,
            evidenciaFecha: 'desfase-origen' as const,
          };
          const observacion = {
            ...base,
            idRegistroFuente: 'fixture03',
            fechaVuelo: '2020-02-05',
            numeroVuelo: 'BTS1',
            horarios,
            demoraLlegadaMinutos: 16,
          };
          const importar = (demoraLlegadaMinutos: number) =>
            module
              .get(VuelosService)
              .importarLote([{ ...observacion, demoraLlegadaMinutos }], job.id);
          expect(await importar(16)).toEqual({ procesadas: 1, insertadas: 1 });
          expect(await importar(90)).toEqual({ procesadas: 1, insertadas: 0 });
          const lista = cuerpo<PaginaHttp<VueloHttp>>(
            await api
              .get(vuelos)
              .query({ fuente: 'BTS', periodo: '2020-02', ...ruta })
              .expect(200),
          );
          expect(lista.total).toBe(1);
          expect(await detalle(lista.datos[0].id)).toMatchObject({
            demoraLlegadaMinutos: 16,
            horarios,
            ejecucionId: job.id,
          });

          // Casos de frontera de OTP con evidencia previa: cancelados, desvíos y sin evidencia.
          const marzo = { fechaVuelo: '2020-03-01', numeroVuelo: 'FW3' };
          await sembrar({
            ...marzo,
            estado: 'CANCELLED',
            demoraLlegadaMinutos: null,
          });
          await sembrar({
            ...marzo,
            estado: 'DIVERTED',
            demoraLlegadaMinutos: null,
          });
          await sembrar({ ...marzo, demoraLlegadaMinutos: null });
          const ultima = await sembrar(marzo);
          await publicar('2020-03');
          expect((await detalle(ultima.id)).metrica).toMatchObject({
            vuelosTotales: 4,
            vuelosOperados: 3,
            vuelosDesviados: 1,
            vuelosSinEvidencia: 1,
            vuelosPuntuales: 1,
            otp15: 50,
          });
          await sembrar({ ...marzo, numeroVuelo: 'FW4' });
          await module
            .get(OtpService)
            .registrarError(new Error('Error de actualización fixture'));
          expect((await detalle(ultima.id)).metrica).toMatchObject({
            pendiente: true,
            errorActualizacion: 'Error de actualización fixture',
          });
          const publica = cuerpo<PaginaHttp<unknown>>(
            await api
              .get(metricas)
              .query({ periodo: '2020-03', ...ruta })
              .expect(200),
          ).datos[0];
          expect(publica).not.toHaveProperty('errorActualizacion');
          expect(publica).not.toHaveProperty('pendiente');

          await api.get(vuelos).query({ limite: 101 }).expect(400);
          await api.get(vuelos).query({ archivo: 'todos' }).expect(400);
          await api.get(metricas).query({ periodo: '2020-13' }).expect(400);
          for (const p of [metricas, vuelos])
            await api.get(p).query({ periodo: '0000-01' }).expect(400);

          // Matriz de roles de la lectura administrativa.
          rol = 'OPERATOR';
          await api.get(vuelos).query({ periodo: '2020-01' }).expect(200);
          expect((await detalle(vigente.id)).metrica).toMatchObject({
            vuelosTotales: 2,
          });
          // Ni el mensaje interno del worker ni la procedencia ETL llegan al OPERATOR.
          const conError = await detalle(ultima.id);
          expect(conError.metrica).toMatchObject({
            pendiente: true,
            conErrorActualizacion: true,
          });
          expect(conError.metrica).not.toHaveProperty('errorActualizacion');
          expect(JSON.stringify(conError)).not.toContain(
            'Error de actualización fixture',
          );
          const ingerida = cuerpo<PaginaHttp<Record<string, unknown>>>(
            await api
              .get(vuelos)
              .query({ fuente: 'BTS', periodo: '2020-02', ...ruta })
              .expect(200),
          );
          expect(ingerida.datos[0]).not.toHaveProperty('ejecucionId');
          expect(await detalle(lista.datos[0].id)).not.toHaveProperty(
            'ejecucionId',
          );
          await api.post(vuelos).send(base).expect(404);
          rol = 'INVITADO';
          await api.get(vuelos).expect(403);
          rol = undefined;
          await api.get(vuelos).expect(403);
        } finally {
          await worker.close();
          await eventos.close();
          await cola.obliterate();
          await cola.close();
          await app.close();
        }
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
  }, 30000);
});
