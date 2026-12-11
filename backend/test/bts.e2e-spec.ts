import { crearOag } from './helpers/oag.js';
import { crearBts } from './helpers/bts.js';
import type { TrabajoOag } from '../src/proveedores/oag/cola-oag.js';
import { CatalogoOagRepository } from '../src/proveedores/oag/infraestructura/catalogo-oag.repository.js';
import { ResolverAlcanceOag } from '../src/proveedores/oag/resolver-alcance-oag.js';
import { proveedoresEjecuciones } from '../src/ingesta/ejecuciones/ejecuciones.module.js';
import { jest } from '@jest/globals';
import { FiltroExcepcionesHttp } from '../src/common/filtros/http-exception.filter.js';
import {
  ADAPTADOR_BTS,
  AdaptadorBts,
} from '../src/proveedores/bts/adaptador/adaptador-bts.js';
import { Test } from '@nestjs/testing';
import { ValidationPipe, type ExecutionContext } from '@nestjs/common';
import { getQueueToken } from '@nestjs/bullmq';
import { Queue, QueueEvents, Worker } from 'bullmq';
import type { Server } from 'node:http';
import request from 'supertest';
import { BtsController } from '../src/proveedores/bts/bts.controller.js';
import { proveedoresBts } from '../src/proveedores/bts/bts.module.js';
import { BtsService } from '../src/proveedores/bts/bts.service.js';
import { JwtAuthGuard } from '../src/common/seguridad/jwt-auth.guard.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { Readable } from 'node:stream';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { VuelosController } from '../src/operaciones/vuelos/vuelos.controller.js';
import { VuelosRepository } from '../src/operaciones/vuelos/infraestructura/vuelos.repository.js';
import { VuelosService } from '../src/operaciones/vuelos/vuelos.service.js';
import { ConsultaOperacionesService } from '../src/operaciones/vuelos/consulta-operaciones.service.js';
import { OtpRepository } from '../src/operaciones/otp/infraestructura/otp.repository.js';
import { OtpService } from '../src/operaciones/otp/otp.service.js';
import { OtpController } from '../src/operaciones/otp/otp.controller.js';
import { proveedoresContextoRuta } from '../src/operaciones/otp/otp.module.js';
import { proveedoresIdentidadesCatalogo } from '../src/proveedores/catalogos/proveedores-catalogos.js';
import { IdentidadesController } from '../src/proveedores/catalogos/identidades.controller.js';
import { periodosCerradosMapa } from '../src/operaciones/dominio/periodos.js';
import {
  crearAeropuertoFixture,
  servicioFixture,
} from './helpers/esquema-fixture.js';

describe('BTS mensual por HTTP y jobs', () => {
  const db = createDatabase();
  afterAll(() => db.close());
  it('reserva el cupo entre commit y encolado mientras arranca otra réplica', async () => {
    const primera = new PrismaService();
    const segunda = new PrismaService();
    const connection = {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
    };
    const nombre = `bts-replicas-${randomUUID()}`;
    const cola = new Queue(nombre, { connection });
    const colaReplica = new Queue(nombre, { connection });
    const colaOag = new Queue<TrabajoOag>(`oag-replicas-${randomUUID()}`, {
      connection,
    });
    const bts = crearBts;
    const oag = crearOag(segunda, colaOag);
    const periodo = periodosCerradosMapa()[0];
    const anterior = process.env.OAG_SUBSCRIPTION_KEY;
    process.env.OAG_SUBSCRIPTION_KEY = 'credencial-sintetica';
    const ids: string[] = [];
    let procesoId: string | undefined;
    let ejecucionId: string | undefined;
    let avisoEncolado!: (id: string) => void;
    const intentoEncolado = new Promise<string>((resolve) => {
      avisoEncolado = resolve;
    });
    let liberar!: () => void;
    const interrumpir = new Promise<void>((resolve) => {
      liberar = resolve;
    });
    let solicitud: ReturnType<BtsService['ejecutar']> | undefined;
    try {
      for (const icao of ['ZXQB', 'ZXQC']) {
        const aeropuerto = await crearAeropuertoFixture(db, {
          icao,
          nombre: icao,
          nombrePais: 'Argentina',
          latitud: 0,
          longitud: 0,
          ubicacion: ubicacionAeropuerto(0, 0),
        });
        ids.push(aeropuerto.id);
      }
      const proceso = await db.orm.public.Servicio.create({
        nombre: nombre,
        slug: `prueba-${randomUUID()}`,
        proveedor: 'OAG',
        entidadDestino: 'otp_metrics',
        pausado: false,
        configuracion: {},
      });
      procesoId = proceso.id;
      const alcance = await new ResolverAlcanceOag(
        new CatalogoOagRepository(segunda),
      ).resolverAlcance({
        periodo,
        origenId: ids[0],
        destinoId: ids[1],
      });

      jest
        .spyOn(cola, 'add')
        .mockImplementationOnce(async (_nombre, _datos, opts) => {
          avisoEncolado(opts!.jobId!);
          await interrumpir;
          throw new Error('Conexión interrumpida después del commit');
        });
      solicitud = bts(primera, cola).ejecutar(periodo);
      ejecucionId = await Promise.race([
        intentoEncolado,
        solicitud.then(() => {
          throw new Error('No se reprodujo la interrupción');
        }),
      ]);
      expect(await colaReplica.getJob(ejecucionId)).toBeUndefined();
      const [, conflicto] = await Promise.allSettled([
        bts(segunda, colaReplica).onModuleInit(),
        oag.ejecutar(undefined, {
          alcance,
          servicio: {
            id: proceso.id,
            actualizadoEn: proceso.actualizadoEn,
          },
        }),
      ]).then(([replica, conflicto]) => {
        if (replica.status === 'rejected') throw replica.reason;
        return [replica, conflicto] as const;
      });
      expect(conflicto).toMatchObject({
        status: 'rejected',
        reason: { status: 409, response: { ejecucionId } },
      });
      expect((await colaReplica.getJob(ejecucionId))?.data).toEqual({
        ejecucionId,
        periodo,
      });
      liberar();
      await expect(solicitud).resolves.toEqual({ ejecucionId });
    } finally {
      liberar();
      await solicitud?.catch(() => undefined);
      await colaOag.obliterate();
      await colaReplica.obliterate();
      await Promise.all([cola.close(), colaReplica.close(), colaOag.close()]);
      if (ejecucionId) {
        await db.orm.public.EventoEjecucion.where({
          ejecucionId,
        }).deleteAndCount();
        await db.orm.public.Ejecucion.where({ id: ejecucionId }).delete();
      }
      if (procesoId)
        await db.orm.public.Servicio.where({ id: procesoId }).delete();
      await db.orm.public.Aeropuerto.where((a) =>
        a.id.in(ids),
      ).deleteAndCount();
      await Promise.all([primera.db.close(), segunda.db.close()]);
      if (anterior === undefined) delete process.env.OAG_SUBSCRIPTION_KEY;
      else process.env.OAG_SUBSCRIPTION_KEY = anterior;
    }
  }, 15000);

  it('encola y publica un mes completo con identidades resueltas, y conserva la cobertura ante un fallo', async () => {
    const rollback = new Error('rollback BTS');
    const connection = {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
    };
    const queue = new Queue(`bts-test-${randomUUID()}`, { connection });
    let rol = 'ADMIN';
    try {
      await db.transaction(async (tx) => {
        const module = await Test.createTestingModule({
          controllers: [
            BtsController,
            OtpController,
            IdentidadesController,
            VuelosController,
          ],
          providers: [
            ...proveedoresIdentidadesCatalogo,
            { provide: ADAPTADOR_BTS, useClass: AdaptadorBts },
            ...proveedoresBts,
            ...proveedoresEjecuciones,
            VuelosService,
            VuelosRepository,
            ConsultaOperacionesService,
            OtpService,
            OtpRepository,
            ...proveedoresContextoRuta,
            {
              provide: getQueueToken('bts-queue'),
              useValue: queue,
            },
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
                  ) => {
                    await tx.execute(
                      tx.raw.sql`SAVEPOINT bts_test`.affectedCount().build(),
                    );
                    try {
                      return await work(tx);
                    } catch (error) {
                      await tx.execute(
                        tx.raw.sql`ROLLBACK TO SAVEPOINT bts_test`
                          .affectedCount()
                          .build(),
                      );
                      throw error;
                    } finally {
                      await tx.execute(
                        tx.raw.sql`RELEASE SAVEPOINT bts_test`
                          .affectedCount()
                          .build(),
                      );
                    }
                  },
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
                .getRequest<{ user: { rol: string } }>().user = { rol };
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
        app.useGlobalFilters(new FiltroExcepcionesHttp());
        await app.init();
        const api = request(app.getHttpServer() as Server);
        try {
          // La programación de BTS vive en Servicios: el cron mensual legado ya no existe.
          await api.get('/administracion/bts/configuracion').expect(404);
          await api.post('/administracion/bts/ejecutar').send({}).expect(400);
          await api
            .post('/administracion/bts/ejecutar')
            .send({ periodo: '2026-13' })
            .expect(400);
          const job = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'BTS'),
            estado: 'pending',
          });
          const csv =
            'FlightDate,DOT_ID_Reporting_Airline,Flight_Number_Reporting_Airline,OriginAirportID,DestAirportID,CRSDepTime,ArrDelay,Cancelled,Diverted,Origin,Dest,IATA_CODE_Reporting_Airline\n2026-08-01,19393,101,10397,12892,0800,-5,0,0,ZZQ,ZZR,0Z\n';
          await expect(
            module
              .get(BtsService)
              .procesar(job.id, '2026-08', Readable.from([csv])),
          ).rejects.toThrow('correspondencias');
          expect(
            (await api.get('/administracion/bts/cobertura').expect(200)).body,
          ).toEqual([]);
          const catalogPending = (
            (
              await api
                .get('/administracion/fuentes/identidades')
                .query({ busqueda: '10397' })
                .expect(200)
            ).body as { datos: unknown[] }
          ).datos;
          expect(catalogPending).not.toEqual(
            expect.arrayContaining([
              expect.objectContaining({ fuente: 'BTS' }),
            ]),
          );
          expect(
            (await api.get('/administracion/bts/correspondencias').expect(200))
              .body,
          ).toMatchObject({
            total: 2,
            datos: expect.arrayContaining([
              expect.objectContaining({ identificador: '10397' }),
            ]),
          });
          expect(
            (
              await api
                .get('/administracion/bts/correspondencias')
                .query({ tipo: 'operadores' })
                .expect(200)
            ).body,
          ).toMatchObject({
            total: 1,
            datos: [
              expect.objectContaining({ identificador: '19393', codigo: '0Z' }),
            ],
          });
          // Rechazar todo vacía los pendientes del tipo; restaurar devuelve uno a la lista.
          const pendientesDe = async (query: object) =>
            (
              await api
                .get('/administracion/bts/correspondencias')
                .query(query)
                .expect(200)
            ).body as { total: number };
          expect(
            (
              await api
                .patch('/administracion/bts/correspondencias/rechazar-todo')
                .send({ tipo: 'operadores' })
                .expect(200)
            ).body,
          ).toEqual({ rechazadas: 1 });
          expect(await pendientesDe({ tipo: 'operadores' })).toMatchObject({
            total: 0,
          });
          expect(
            await pendientesDe({ tipo: 'operadores', estado: 'rechazada' }),
          ).toMatchObject({ total: 1 });
          await api
            .patch('/administracion/bts/correspondencias/rechazo')
            .send({
              tipo: 'operadores',
              identificador: '19393',
              rechazado: false,
            })
            .expect(200);
          expect(await pendientesDe({ tipo: 'operadores' })).toMatchObject({
            total: 1,
          });
          await api
            .patch('/administracion/bts/correspondencias/rechazar-todo')
            .send({ tipo: 'aeropuertos' })
            .expect(200, { rechazadas: 2 });
          expect(await pendientesDe({})).toMatchObject({ total: 0 });
          for (const identificador of ['10397', '12892'])
            await api
              .patch('/administracion/bts/correspondencias/rechazo')
              .send({ tipo: 'aeropuertos', identificador, rechazado: false })
              .expect(200);
          await api
            .patch('/administracion/bts/correspondencias/rechazo')
            .send({
              tipo: 'aeropuertos',
              identificador: '99999',
              rechazado: true,
            })
            .expect(409);
          expect(
            (
              await api
                .get(`/administracion/bts/ejecuciones/${job.id}/descartes`)
                .expect(200)
            ).body,
          ).toEqual([
            expect.objectContaining({
              numeroFila: 1,
              motivo: 'Faltan correspondencias BTS explícitas',
            }),
          ]);
          const { ejecucionId } = (
            await api
              .post('/administracion/bts/ejecutar')
              .send({ periodo: '2026-08' })
              .expect(201)
          ).body as { ejecucionId: string };
          await api
            .post('/administracion/bts/ejecutar')
            .send({ periodo: '2026-08' })
            .expect(409);
          await (await queue.getJob(ejecucionId))!.remove();
          await module.get(BtsService).onModuleInit();
          expect(await queue.getJob(ejecucionId)).toBeDefined();
          const country = await tx.orm.public.Pais.create({
            nombre: `BTS fixture ${randomUUID()}`,
          });
          const origin = await crearAeropuertoFixture(tx, {
            nombre: 'Origen BTS fixture',
            nombrePais: country.nombre,
            paisId: country.id,
            latitud: 0,
            longitud: 0,
            ubicacion: ubicacionAeropuerto(0, 0),
          });
          const destination = await crearAeropuertoFixture(tx, {
            nombre: 'Destino BTS fixture',
            nombrePais: country.nombre,
            paisId: country.id,
            latitud: 1,
            longitud: 1,
            ubicacion: ubicacionAeropuerto(1, 1),
          });
          const airline = await tx.orm.public.Aerolinea.create({
            nombre: 'Operador BTS fixture',
          });
          await api
            .patch('/administracion/bts/correspondencias')
            .send({
              tipo: 'aeropuertos',
              identificador: '10397',
              entidadId: origin.id,
            })
            .expect(200);
          await api
            .patch('/administracion/bts/correspondencias')
            .send({
              tipo: 'aeropuertos',
              identificador: '12892',
              entidadId: origin.id,
            })
            .expect(409);
          await api
            .patch('/administracion/bts/correspondencias')
            .send({
              tipo: 'aeropuertos',
              identificador: '12892',
              entidadId: destination.id,
            })
            .expect(200);
          await api
            .patch('/administracion/bts/correspondencias')
            .send({
              tipo: 'operadores',
              identificador: '19393',
              entidadId: airline.id,
            })
            .expect(200);
          const archivo = join(process.cwd(), 'test/fixtures/bts-month.zip');
          const events = new QueueEvents(queue.name, { connection });
          const queuedJob = await queue.getJob(ejecucionId);
          const worker = new Worker<{ ejecucionId: string; periodo: string }>(
            queue.name,
            async ({ data, name }) => {
              if (name === 'recuperar') return;
              if (data.periodo === '2026-07')
                throw new Error('Worker interrumpido');
              return module
                .get(BtsService)
                .importar(data.ejecucionId, data.periodo, archivo);
            },
            { connection },
          );
          try {
            await events.waitUntilReady();
            expect(await queuedJob!.waitUntilFinished(events, 10000)).toEqual({
              procesadas: 31,
              insertadas: 31,
              descartadas: 0,
            });
            await module.get(BtsService).recuperar();
            const interrumpida = await tx.orm.public.Ejecucion.create({
              servicioId: await servicioFixture(tx, 'BTS'),
              periodo: '2026-07',
              estado: 'running',
              instantaneaConfiguracion: {
                conexion: { periodo: '2026-07' },
                mapeoEsquema: [],
                configuracionProgramacion: {},
              },
            });
            const fallida = await queue.add(
              'mes',
              { ejecucionId: interrumpida.id, periodo: '2026-07' },
              { jobId: interrumpida.id, attempts: 1 },
            );
            await expect(
              fallida.waitUntilFinished(events, 10000),
            ).rejects.toThrow('Worker interrumpido');
            await module.get(BtsService).onModuleInit();
            expect(
              (await api.get('/administracion/bts/ejecuciones').expect(200))
                .body,
            ).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  id: interrumpida.id,
                  periodo: '2026-07',
                  estado: 'failed',
                }),
              ]),
            );
          } finally {
            await worker.close();
            await events.close();
          }
          expect(
            (await api.get('/administracion/bts/cobertura').expect(200)).body,
          ).toEqual([
            expect.objectContaining({
              periodo: '2026-08',
              filas: 31,
              ejecucionId,
            }),
          ]);
          expect(
            (
              await api
                .get('/administracion/vuelos')
                .query({
                  fuente: 'BTS',
                  origenId: origin.id,
                  periodo: '2026-08',
                })
                .expect(200)
            ).body,
          ).toMatchObject({
            total: 31,
            datos: expect.arrayContaining([
              expect.objectContaining({
                fechaVuelo: '2026-08-31',
                horarios: {
                  evidenciaFecha: 'fecha-informada',
                  salidaProgramadaUtc: null,
                  salidaRealUtc: null,
                  llegadaProgramadaUtc: null,
                  llegadaRealUtc: null,
                  desfaseOrigenMinutos: null,
                },
              }),
            ]),
          });
          await module.get(OtpService).recalcularPendientes();
          const query = {
            periodo: '2026-08',
            origenId: origin.id,
            destinoId: destination.id,
          };
          expect(
            (await api.get('/metricas/rutas').query(query).expect(200)).body,
          ).toMatchObject({
            datos: [
              expect.objectContaining({
                otp15: 50,
                vuelosOperados: 4,
                vuelosTotales: 31,
                fuentes: ['BTS'],
              }),
            ],
          });
          // Datos de BTS: el mismo tramo por mes y por año, y nada de otra fuente.
          const tramos = (periodo: string) =>
            api
              .get('/administracion/bts/puntualidad')
              .query({ periodo, origenId: origin.id })
              .expect(200);
          for (const periodo of ['2026-08', '2026']) {
            expect((await tramos(periodo)).body).toMatchObject({
              total: 1,
              datos: [
                expect.objectContaining({
                  origenId: origin.id,
                  destinoId: destination.id,
                  vuelosTotales: 31,
                  otp15: 50,
                  fuentes: ['BTS'],
                }),
              ],
            });
          }
          expect((await tramos('2025')).body).toMatchObject({ total: 0 });
          await api
            .get('/administracion/bts/puntualidad')
            .query({ periodo: '2026-13' })
            .expect(400);
          expect(
            await tx.orm.public.MetricaRuta.first({
              origenId: origin.id,
              destinoId: destination.id,
              aerolineaId: airline.id,
              periodo: '2026-08-01',
            }),
          ).toMatchObject({ ejecucionId: ejecucionId });
          const servicioBts = await servicioFixture(tx, 'BTS');
          const prepararMes = (periodo: string) =>
            tx.orm.public.Ejecucion.create({
              servicioId: servicioBts,
              periodo,
              estado: 'pending',
              instantaneaConfiguracion: {
                conexion: { periodo },
                mapeoEsquema: [],
                configuracionProgramacion: {},
              },
            });
          const retry = await prepararMes('2026-08');
          expect(
            await module
              .get(BtsService)
              .importar(
                retry.id,
                '2026-08',
                join(process.cwd(), 'test/fixtures/bts-month.zip'),
              ),
          ).toEqual({ procesadas: 31, insertadas: 31, descartadas: 0 });
          await module.get(BtsService).recuperar();
          // BullMQ may deliver a previously committed job again after losing its lock.
          expect(
            await module
              .get(BtsService)
              .importar(ejecucionId, '2026-08', 'never-read.zip'),
          ).toEqual({ procesadas: 31, insertadas: 31, descartadas: 0 });
          const broken = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'BTS'),
            estado: 'pending',
          });
          await expect(
            module
              .get(BtsService)
              .procesar(broken.id, '2026-08', Readable.from([csv])),
          ).rejects.toThrow('Mes incompleto');
          expect(
            (await api.get('/administracion/bts/cobertura').expect(200)).body,
          ).toEqual([
            expect.objectContaining({
              periodo: '2026-08',
              filas: 31,
              ejecucionId: retry.id,
            }),
          ]);
          const operadoraAusente = await tx.orm.public.Aerolinea.create({
            nombre: 'BTS ausente en revisión',
          });
          const poblacionVacia = {
            origenId: origin.id,
            destinoId: destination.id,
            aerolineaId: operadoraAusente.id,
            periodo: '2026-08-01',
          };
          await tx.orm.public.MetricaRuta.create({
            ...poblacionVacia,
            ejecucionId: retry.id,
            fuentes: ['BTS'],
            vuelosTotales: 1,
            actualizadoEn: '2026-09-01 00:00:00',
          });
          const revision = await prepararMes('2026-08');
          expect(
            await module
              .get(BtsService)
              .importar(
                revision.id,
                '2026-08',
                join(process.cwd(), 'test/fixtures/bts-month-revision.zip'),
              ),
          ).toEqual({ procesadas: 31, insertadas: 31, descartadas: 0 });
          await module.get(BtsService).recuperar();
          expect(
            await tx.orm.public.MetricaRuta.first(poblacionVacia),
          ).toMatchObject({
            vuelosTotales: 0,
            ejecucionId: revision.id,
          });
          for (const id of [ejecucionId, retry.id, revision.id]) {
            const operaciones = await tx.orm.public.Vuelo.where({
              ejecucionId: id,
            }).all();
            expect(operaciones).toHaveLength(31);
          }
          await module.get(OtpService).recalcularPendientes();
          expect(
            (await api.get('/metricas/rutas').query(query).expect(200)).body,
          ).toMatchObject({
            datos: [
              expect.objectContaining({
                otp15: 50,
                vuelosOperados: 4,
                vuelosTotales: 31,
              }),
            ],
          });
          await tx.orm.public.Aeropuerto.where({ id: origin.id }).update({
            iata: 'QZX',
          });
          await tx.orm.public.Aeropuerto.where({ id: destination.id }).update({
            iata: 'QZY',
          });
          await tx.orm.public.Aerolinea.where({ id: airline.id }).update({
            iata: 'QZ',
          });
          const countryAirport = await crearAeropuertoFixture(tx, {
            nombre: 'Aeropuerto adicional BTS',
            nombrePais: country.nombre,
            paisId: country.id,
            iata: 'QZZ',
            latitud: 2,
            longitud: 2,
            ubicacion: ubicacionAeropuerto(2, 2),
          });
          const { ejecucionId: partialId } = (
            await api
              .post('/administracion/bts/ejecutar')
              .send({ periodo: '2026-07' })
              .expect(201)
          ).body as { ejecucionId: string };
          expect(
            await tx.orm.public.EventoEjecucion.first({
              ejecucionId: partialId,
              intento: 0,
              nivel: 'info',
            }),
          ).toMatchObject({ mensaje: 'Carga BTS solicitada para 2026-07' });
          const [header] = csv.split('\n');
          const days = Array.from(
            { length: 31 },
            (_, day) =>
              `2026-07-${String(day + 1).padStart(2, '0')},19393,101,10397,99991,0800,-5,0,0,QZX,QZZ,WN`,
          );
          const unmapped =
            '2026-07-01,19393,102,10397,99992,0800,-5,0,0,QZX,ZZQ,WN';
          await expect(
            module
              .get(BtsService)
              .procesar(
                partialId,
                '2026-07',
                Readable.from([[header, ...days, unmapped].join('\n')]),
              ),
          ).resolves.toEqual({
            procesadas: 31,
            insertadas: 31,
            descartadas: 1,
          });
          expect(
            await tx.orm.public.IdentidadAeropuerto.first({
              proveedor: 'BTS',
              identificador: '99991',
            }),
          ).toMatchObject({ aeropuertoId: countryAirport.id });
          expect(
            (await api.get('/administracion/bts/cobertura').expect(200)).body,
          ).not.toEqual(
            expect.arrayContaining([
              expect.objectContaining({ periodo: '2026-07' }),
            ]),
          );
          const mesSinEvidencia = await prepararMes('2026-06');
          const junio = days
            .slice(0, 30)
            .map((fila, i) =>
              fila
                .replace('2026-07', '2026-06')
                .replace('0800,-5', i === 0 ? '0800,' : '0800,15'),
            );
          await module
            .get(BtsService)
            .procesar(
              mesSinEvidencia.id,
              '2026-06',
              Readable.from([[header, ...junio].join('\n')]),
            );
          await module.get(BtsService).recuperar();
          expect(
            (
              await api
                .get('/metricas/rutas')
                .query({
                  periodo: '2026-06',
                  origenId: origin.id,
                  destinoId: countryAirport.id,
                })
                .expect(200)
            ).body,
          ).toMatchObject({
            datos: [
              {
                vuelosTotales: 30,
                vuelosSinEvidencia: 1,
                vuelosPuntuales: 29,
                otp15: 100,
                fuentes: ['BTS'],
              },
            ],
          });
          const oag = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'OAG'),
            estado: 'pending',
          });
          const conflicto = await api
            .post('/administracion/bts/ejecutar')
            .send({ periodo: '2026-06' })
            .expect(409);
          expect(conflicto.body).toMatchObject({ ejecucionId: oag.id });
          const fallida = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'BTS'),
            estado: 'failed',
          });
          const leer = jest.fn<() => Promise<Readable>>();
          await expect(
            module.get(BtsService).procesar(fallida.id, '2026-06', leer),
          ).rejects.toMatchObject({ response: { ejecucionId: oag.id } });
          expect(leer).not.toHaveBeenCalled();
          expect(
            await tx.orm.public.Ejecucion.first({ id: fallida.id }),
          ).toMatchObject({ estado: 'failed' });
          await tx.orm.public.Ejecucion.where({ id: oag.id }).update({
            estado: 'completed',
            iniciadoEn: '2026-07-01 00:00:00',
            finalizadoEn: '2026-07-01 00:01:00',
          });
          const autorizada = {
            origenId: origin.id,
            destinoId: countryAirport.id,
            aerolineaId: airline.id,
          };
          const poblacion = { ...autorizada, periodo: '2026-06-01' };
          await tx.orm.public.MetricaRuta.where(poblacion).update({
            ejecucionId: oag.id,
            fuentes: ['OAG'],
            vuelosPuntuales: 0,
          });
          const iniciarBts = async (
            autorizarCambioFuente: (typeof autorizada)[],
          ) => {
            const response = await api
              .post('/administracion/bts/ejecutar')
              .send({
                periodo: '2026-06',
                autorizarCambioFuente,
              })
              .expect(201);
            const { ejecucionId } = response.body as { ejecucionId: string };
            await module
              .get(BtsService)
              .procesar(
                ejecucionId,
                '2026-06',
                Readable.from([[header, ...junio].join('\n')]),
              );
            await module.get(BtsService).recuperar();
            return ejecucionId;
          };
          await iniciarBts([]);
          expect(
            await tx.orm.public.MetricaRuta.first(poblacion),
          ).toMatchObject({
            ejecucionId: oag.id,
            vuelosPuntuales: 0,
          });
          const btsAutorizada = await iniciarBts([autorizada]);
          expect(
            await tx.orm.public.MetricaRuta.first(poblacion),
          ).toMatchObject({
            ejecucionId: btsAutorizada,
            vuelosPuntuales: 29,
          });
          const diagnostico = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'BTS'),
            estado: 'pending',
          });
          const filasInvalidas = [
            junio[0].replace('19393', '?'),
            junio[1].replace('0800', '2500'),
            junio[2].replace('2026-06', '2026-05'),
          ];
          await expect(
            module
              .get(BtsService)
              .procesar(
                diagnostico.id,
                '2026-06',
                Readable.from([
                  [header, ...junio, junio[0], ...filasInvalidas].join('\n'),
                ]),
              ),
          ).rejects.toThrow('Mes incompleto');
          const eventos = await tx.orm.public.EventoEjecucion.where({
            ejecucionId: diagnostico.id,
            nivel: 'error',
          }).all();
          expect(eventos).toEqual([
            expect.objectContaining({
              mensaje: expect.stringContaining(
                'identidad 2, formato 1, elegibilidad 1',
              ),
            }),
          ]);
          rol = 'USER';
          await api.get('/administracion/bts/correspondencias').expect(403);
        } finally {
          await app.close();
        }
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await queue.obliterate();
      await queue.close();
    }
  }, 20000);
});
