import {
  CARGAS_VUELOS,
  type CargasVuelos,
} from '../src/ingesta/aplicacion/carga-vuelos.js';
import { CargasVuelosController } from '../src/ingesta/procesos/cargas-vuelos.controller.js';
import { periodosCerradosMapa } from '../src/operaciones/dominio/periodos.js';
import { PROCESO_OAG_ID } from '../src/ingesta/servicios/servicios.constants.js';
import { CampaniaOag } from '../src/proveedores/oag/campania-oag.service.js';
import { SERVICIO_OAG } from '../src/proveedores/oag/servicio-oag.js';
import { proveedoresEjecuciones } from '../src/ingesta/ejecuciones/ejecuciones.module.js';
import { proveedoresOag } from '../src/proveedores/oag/oag.module.js';
import { OagProcessor } from '../src/proveedores/oag/oag.processor.js';
import {
  demoraReintentoOag,
  type TrabajoOag,
} from '../src/proveedores/oag/cola-oag.js';
import { jest } from '@jest/globals';
import { getQueueToken } from '@nestjs/bullmq';
import { ValidationPipe, type ExecutionContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { VuelosController } from '../src/operaciones/vuelos/vuelos.controller.js';
import { VuelosRepository } from '../src/operaciones/vuelos/infraestructura/vuelos.repository.js';
import { VuelosService } from '../src/operaciones/vuelos/vuelos.service.js';
import { ConsultaOperacionesService } from '../src/operaciones/vuelos/consulta-operaciones.service.js';
import { OagController } from '../src/proveedores/oag/oag.controller.js';
import { OagService } from '../src/proveedores/oag/oag.service.js';
import { ProcesarOag } from '../src/proveedores/oag/procesar-oag.service.js';
import { RecuperacionOag } from '../src/proveedores/oag/recuperacion-oag.service.js';
import { JwtAuthGuard } from '../src/common/seguridad/jwt-auth.guard.js';
import { OtpController } from '../src/operaciones/otp/otp.controller.js';
import { proveedoresContextoRuta } from '../src/operaciones/otp/otp.module.js';
import { OtpRepository } from '../src/operaciones/otp/infraestructura/otp.repository.js';
import { OtpService } from '../src/operaciones/otp/otp.service.js';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { RedisService } from '../src/infraestructura/redis/redis.service.js';
import { ubicacionAeropuerto } from '../src/catalogo/aeropuertos/ubicacion.js';
import { cuotaOag } from '../src/proveedores/oag/cuota-oag.js';
import { paginasOag } from '../src/proveedores/oag/adaptador/flight-info.js';
import {
  crearAeropuertoFixture,
  servicioFixture,
} from './helpers/esquema-fixture.js';

describe('Ingesta OAG por administración y lectura pública del mapa', () => {
  const db = createDatabase();
  afterAll(() => db.close());

  it('comparte Retry-After entre consumidores Redis aunque el intervalo sea cero', async () => {
    const primero = new Redis({
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
      maxRetriesPerRequest: 1,
    });
    const segundo = primero.duplicate();
    const clave = randomUUID();
    const consulta = {
      origenCodigo: 'QZXZ',
      destinoCodigo: 'QZYZ',
      tipoCodigo: 'ICAO' as const,
      periodo: periodosCerradosMapa()[0],
    };
    let peticion = 0;
    const fetchOag = jest.spyOn(globalThis, 'fetch').mockImplementation(() => {
      peticion = Date.now();
      return Promise.resolve(Response.json({ data: [] }));
    });
    try {
      const inicioPausa = Date.now();
      await cuotaOag(primero, clave, 0).pausar(inicioPausa + 1000);
      await expect(
        paginasOag(consulta, clave, {
          cuota: cuotaOag(segundo, clave, 0),
        }).next(),
      ).resolves.toMatchObject({ value: { filas: [], cursor: null } });
      expect(fetchOag).toHaveBeenCalledTimes(1);
      expect(peticion - inicioPausa).toBeGreaterThanOrEqual(1000);
    } finally {
      fetchOag.mockRestore();
      await Promise.all([primero.quit(), segundo.quit()]);
    }
  });

  it('publica una corrida paginada de forma idempotente y conserva la última publicación ante cuota agotada', async () => {
    const periodo = periodosCerradosMapa()[0];
    const [anio, mes] = periodo.split('-').map(Number);
    const dia = (fecha: string) =>
      fecha
        .replaceAll(
          '2026-10-31',
          `${periodo}-${new Date(Date.UTC(anio, mes, 0)).getUTCDate()}`,
        )
        .replaceAll('2026-10-25', `${periodo}-25`)
        .replaceAll(
          '2026-11-01',
          new Date(Date.UTC(anio, mes, 1)).toISOString().slice(0, 10),
        );
    const rollback = new Error('rollback OAG');
    const claveAnterior = process.env.OAG_SUBSCRIPTION_KEY;
    const limiteAnterior = process.env.OAG_PAGE_SIZE;
    process.env.OAG_SUBSCRIPTION_KEY = 'clave-sintetica-oag';
    process.env.OAG_PAGE_SIZE = '100';
    // Las páginas son sintéticas: la separación real excedería las esperas.
    const intervaloAnterior = process.env.OAG_MIN_REQUEST_INTERVAL_MS;
    process.env.OAG_MIN_REQUEST_INTERVAL_MS = '0';
    const rol = 'ADMIN';
    const connection = {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
    };
    const queue = new Queue<TrabajoOag>(`oag-test-${randomUUID()}`, {
      connection,
    });
    const events = new QueueEvents(queue.name, { connection });
    try {
      await db.transaction(async (tx) => {
        // El servicio OAG del sistema se siembra al arrancar; la base descartable puede no tenerlo.
        await tx.orm.public.Servicio.createAndCount([SERVICIO_OAG], {
          onConflict: 'skip',
        });
        const servicioOag = await tx.orm.public.Servicio.where({
          id: PROCESO_OAG_ID,
        }).update({ pausado: true });
        if (!servicioOag) throw new Error('Falta el servicio OAG del sistema');
        // La configuración de OAG se edita desde Servicios: la prueba escribe el servicio del sistema.
        const configurarOag = ({
          pausado,
          ...conexion
        }: {
          pausado: boolean;
          periodo: string;
          origenId?: string;
          destinoId?: string;
          tramos?: { origenId: string; destinoId: string }[];
        }) =>
          tx.orm.public.Servicio.where({ id: PROCESO_OAG_ID }).update({
            pausado,
            configuracion: {
              ...(servicioOag.configuracion as Record<string, never>),
              conexion,
            },
          });
        const [origen, destino] = await Promise.all(
          ['QZXZ', 'QZYZ'].map((icao) =>
            crearAeropuertoFixture(tx, {
              icao,
              nombre: icao,
              nombrePais: 'Argentina',
              latitud: 0,
              longitud: 0,
              ubicacion: ubicacionAeropuerto(0, 0),
            }),
          ),
        );
        const aerolinea = await tx.orm.public.Aerolinea.create({
          nombre: 'OAG ficticia',
          iata: null,
          icao: '8Z7',
        });
        let fallarTrasEscrituras = false;
        const module = await Test.createTestingModule({
          imports: [ConfigModule],
          controllers: [
            OagController,
            OtpController,
            VuelosController,
            CargasVuelosController,
          ],
          providers: [
            ...proveedoresOag,
            ...proveedoresEjecuciones,
            RedisService,
            {
              provide: CARGAS_VUELOS,
              inject: [OagService],
              useFactory: (oag: OagService): CargasVuelos => ({
                coberturaMensual: 'Fixture mensual',
                ultimoPeriodoMensual: () => Promise.resolve('2026-09'),
                mensual: () => Promise.resolve({ ejecucionId: 'fixture' }),
                tramo: (consulta, actor) => oag.ejecutarTramo(consulta, actor),
              }),
            },
            OtpService,
            OtpRepository,
            ...proveedoresContextoRuta,
            VuelosService,
            VuelosRepository,
            ConsultaOperacionesService,
            { provide: getQueueToken('oag-queue'), useValue: queue },
            {
              provide: PrismaService,
              useValue: {
                models: tx.orm.public,
                db: {
                  orm: tx.orm,
                  sql: tx.sql,
                  raw: tx.raw,
                  query: tx.query.bind(tx),
                  transaction: async <T>(
                    work: (inner: typeof tx) => Promise<T>,
                  ) => {
                    const ejecutarSql = (sql: ReturnType<typeof tx.raw.sql>) =>
                      tx.execute(sql.affectedCount().build());
                    await ejecutarSql(tx.raw.sql`SAVEPOINT publicacion_oag`);
                    try {
                      const resultado = await work(tx);
                      if (fallarTrasEscrituras) {
                        fallarTrasEscrituras = false;
                        throw new Error('Fallo simulado antes del commit');
                      }
                      return resultado;
                    } catch (error) {
                      await ejecutarSql(
                        tx.raw.sql`ROLLBACK TO SAVEPOINT publicacion_oag`,
                      );
                      throw error;
                    } finally {
                      await ejecutarSql(
                        tx.raw.sql`RELEASE SAVEPOINT publicacion_oag`,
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
        await app.init();
        const procesador = new OagProcessor(
          app.get(RecuperacionOag),
          app.get(ProcesarOag),
          app.get(CampaniaOag),
        );
        const worker = new Worker<TrabajoOag>(
          queue.name,
          (job, token) =>
            job.name === 'recuperar'
              ? Promise.resolve()
              : procesador.process(job, token),
          { connection, settings: { backoffStrategy: demoraReintentoOag } },
        );
        try {
          await events.waitUntilReady();
          const api = request(app.getHttpServer() as Server);
          const endpoint = '/administracion/oag';
          await api
            .post(endpoint + '/ejecutar')
            .send({})
            .expect(409);
          const config = {
            pausado: false,
            origenId: origen.id,
            destinoId: destino.id,
            periodo: periodo,
          };
          await configurarOag(config);

          const fila = (
            flightNumber: number,
            state: string,
            real?: string,
            utcDst?: string,
          ) => ({
            flightNumber,
            scheduleInstanceKey: `synthetic-${flightNumber}`,
            carrier: { icao: '8Z7' },
            departure: {
              airport: { icao: 'QZXZ' },
              date: utcDst
                ? { local: dia('2026-10-25'), utc: dia('2026-10-25') }
                : { local: dia('2026-10-31'), utc: dia('2026-11-01') },
              time: utcDst
                ? { local: '0230', utc: utcDst }
                : { local: '2300', utc: '0300' },
            },
            arrival: {
              airport: { icao: 'QZYZ' },
              date: { utc: dia('2026-11-01') },
              time: { utc: '0500' },
            },
            statusDetails: [
              {
                state,
                updatedAt: dia('2026-11-01T05:20:00Z'),
                departure: real
                  ? {
                      actualTime: {
                        outGate: { utc: dia('2026-11-01T04:05:00Z') },
                      },
                    }
                  : undefined,
                arrival: { actualTime: { inGate: { utc: real } } },
              },
              ...(real
                ? [{ state, updatedAt: dia('2026-11-01T05:30:00Z') }]
                : []),
            ],
          });
          let sinCuota = false;
          let limiteTransitorio = false;
          let esperaHasta = 0;
          let sinCobertura = false;
          let fallarAlPublicar = false;
          let paginaTruncada = false;
          let faltanPaginas = false;
          let errorCredencial: number | undefined;
          let consultasInversas = 0;
          let probarMultiplesTramos = false;
          const fetchOag = jest
            .spyOn(globalThis, 'fetch')
            .mockImplementation((input, options) => {
              const url = new URL(input instanceof Request ? input.url : input);
              expect(url.origin).toBe('https://api.oag.com');
              expect(
                new Headers(options?.headers).get('Subscription-Key'),
              ).toBe('clave-sintetica-oag');
              if (
                probarMultiplesTramos &&
                url.searchParams.get('DepartureAirport') === 'QZYZ'
              ) {
                consultasInversas++;
                return Promise.resolve(
                  consultasInversas === 1
                    ? new Response(null, {
                        status: 503,
                        headers: { 'Retry-After': '0' },
                      })
                    : Response.json({ data: [], paging: { totalCount: 0 } }),
                );
              }
              expect(url.searchParams.get('DepartureAirport')).toBe('QZXZ');
              if (errorCredencial)
                return Promise.resolve(
                  new Response(null, { status: errorCredencial }),
                );
              if (url.searchParams.has('After')) {
                if (esperaHasta && fetchOag.mock.calls.length === 2) {
                  esperaHasta = Date.now() + 1000;
                  return Promise.resolve(
                    new Response(null, {
                      status: 429,
                      headers: { 'Retry-After': '1' },
                    }),
                  );
                }
                if (esperaHasta)
                  expect(Date.now()).toBeGreaterThanOrEqual(esperaHasta);
                if (limiteTransitorio) {
                  limiteTransitorio = false;
                  return Promise.resolve(
                    new Response(null, {
                      status: 429,
                      headers: { 'Retry-After': '0' },
                    }),
                  );
                }
                if (sinCuota)
                  return Promise.resolve(
                    new Response(null, {
                      status: 429,
                      headers: { 'Retry-After': '0' },
                    }),
                  );
                fallarTrasEscrituras = fallarAlPublicar;
                return Promise.resolve(
                  Response.json({
                    data: [
                      fila(1, 'InGate', dia('2026-11-01T05:15:00Z')),
                      fila(3, 'Canceled', undefined, '0030'),
                      {
                        ...fila(4, 'InGate', undefined, '0130'),
                        statusDetails: [
                          {
                            state: 'InGate',
                            irregularOperationType: 'Diversion',
                          },
                        ],
                      },
                      fila(5, 'InGate'),
                      {
                        ...fila(6, 'InAir'),
                        statusDetails: [
                          { state: 'Diverted', diversionAirport: 'ABC' },
                        ],
                      },
                    ],
                    paging: faltanPaginas ? {} : { totalCount: 7, next: '' },
                  }),
                );
              }
              if (sinCobertura)
                return Promise.resolve(
                  Response.json({ data: [fila(6, 'Landed')] }),
                );
              if (paginaTruncada)
                return Promise.resolve(
                  Response.json({
                    data: [fila(1, 'InGate', dia('2026-11-01T05:15:00Z'))],
                    paging: { totalCount: 7 },
                  }),
                );
              return Promise.resolve(
                Response.json({
                  data: [
                    {
                      ...fila(1, 'InGate'),
                      statusDetails: [
                        {
                          state: 'InGate',
                          updatedAt: dia('2026-11-01T05:45:00Z'),
                        },
                      ],
                    },
                    fila(2, 'InGate', dia('2026-11-01T05:15:01Z')),
                  ],
                  paging: {
                    ...(faltanPaginas ? { totalPages: 3 } : { totalCount: 7 }),
                    next: 'https://api.oag.com/flight-instances?After=pag2',
                  },
                }),
              );
            });
          const ejecutar = async (
            estado: string,
            fallo?: string,
            anterior?: string,
            autorizadas?: string[],
          ) => {
            const res = await api
              .post(
                anterior
                  ? `${endpoint}/ejecuciones/${anterior}/reintentar`
                  : endpoint + '/ejecutar',
              )
              .send(autorizadas ? { autorizarCambioFuente: autorizadas } : {})
              .expect(201);
            const { ejecucionId: id } = res.body as { ejecucionId: string };
            const job = await queue.getJob(id);
            expect(job?.data).toMatchObject({ ejecucionId: id });
            if (!job) throw new Error('No se encoló OAG');
            const trabajo = job.waitUntilFinished(events, 5000);
            if (fallo) await expect(trabajo).rejects.toThrow(fallo);
            else {
              await trabajo;
              await app.get(RecuperacionOag).recuperar();
            }
            const historial = await api
              .get(endpoint + '/ejecuciones')
              .expect(200);
            expect(historial.body).toEqual(
              expect.arrayContaining([
                expect.objectContaining({ id, estado, periodo: periodo }),
              ]),
            );
            expect(historial.text).not.toContain('clave-sintetica-oag');
            return id;
          };
          const metrica = async () => {
            const res = await api
              .get('/metricas/rutas')
              .query({ periodo, origenId: origen.id, destinoId: destino.id })
              .expect(200);
            return (res.body as { datos: unknown }).datos;
          };
          jest
            .spyOn(queue, 'add')
            .mockRejectedValueOnce(new Error('Redis no recibió el trabajo'));
          const aceptada = await api
            .post(endpoint + '/ejecutar')
            .send({})
            .expect(201);
          const idRecuperado = (aceptada.body as { ejecucionId: string })
            .ejecucionId;
          expect(await queue.getJob(idRecuperado)).toBeUndefined();
          await api
            .post(endpoint + '/ejecutar')
            .send({})
            .expect(409);
          await app.get(RecuperacionOag).onModuleInit();
          const recuperada = await queue.getJob(idRecuperado);
          if (!recuperada) throw new Error('No se recuperó la ejecución OAG');
          await recuperada.waitUntilFinished(events, 5000);
          await app.get(RecuperacionOag).recuperar();
          expect(fetchOag).toHaveBeenCalledTimes(2);
          const eventoPaginacion = await tx.orm.public.EventoEjecucion.first({
            ejecucionId: idRecuperado,
            mensaje: 'OAG completó la paginación: 2 páginas, 7 filas recibidas',
          });
          expect(eventoPaginacion).toBeTruthy();
          const operaciones = await api
            .get('/administracion/vuelos')
            .query({ fuente: 'OAG', origenId: origen.id, periodo: periodo })
            .expect(200);
          expect(operaciones.body).toMatchObject({
            total: 6,
            datos: expect.arrayContaining([
              expect.objectContaining({
                numeroVuelo: '1',
                fechaVuelo: dia('2026-10-31'),
                horarios: {
                  salidaProgramadaUtc: dia('2026-11-01T03:00:00.000Z'),
                  salidaRealUtc: dia('2026-11-01T04:05:00.000Z'),
                  llegadaProgramadaUtc: dia('2026-11-01T05:00:00.000Z'),
                  llegadaRealUtc: dia('2026-11-01T05:15:00.000Z'),
                  desfaseOrigenMinutos: -240,
                  evidenciaFecha: 'desfase-origen',
                },
              }),
              expect.objectContaining({
                estado: 'CANCELLED',
                fechaVuelo: dia('2026-10-25'),
                horarios: expect.objectContaining({
                  salidaRealUtc: null,
                  llegadaRealUtc: null,
                  desfaseOrigenMinutos: 120,
                  salidaProgramadaUtc: dia('2026-10-25T00:30:00.000Z'),
                }),
              }),
              expect.objectContaining({
                estado: 'DIVERTED',
                fechaVuelo: dia('2026-10-25'),
                horarios: expect.objectContaining({
                  salidaRealUtc: null,
                  llegadaRealUtc: null,
                  desfaseOrigenMinutos: 60,
                  salidaProgramadaUtc: dia('2026-10-25T01:30:00.000Z'),
                }),
              }),
            ]),
          });
          const sinDatos = await api
            .get('/metricas/rutas')
            .query({ periodo, origenId: destino.id, destinoId: origen.id })
            .expect(200);
          expect((sinDatos.body as { datos: unknown }).datos).toEqual([]);
          const esperado = [
            expect.objectContaining({
              otp15: 100 / 3,
              vuelosTotales: 6,
              vuelosElegiblesOtp: 3,
              vuelosSinEvidencia: 2,
              vuelosCancelados: 1,
              vuelosDesviados: 1,
              vuelosPuntuales: 1,
              fuentes: ['OAG'],
            }),
          ];
          expect(await metrica()).toEqual(esperado);
          const rutas = await api
            .get('/metricas/rutas')
            .query({
              periodo,
              origenId: origen.id,
              destinoId: destino.id,
              aerolineaId: aerolinea.id,
            })
            .expect(200);
          expect(rutas.body).toMatchObject({ datos: esperado, total: 1 });
          limiteTransitorio = true;
          fetchOag.mockClear();
          await ejecutar('completed');
          expect(fetchOag).toHaveBeenCalledTimes(3);
          expect(fetchOag.mock.calls[2]?.[0]).toBe(fetchOag.mock.calls[1]?.[0]);
          expect(await metrica()).toEqual(esperado);
          fetchOag.mockClear();
          esperaHasta = Date.now();
          await ejecutar('completed');
          expect(fetchOag).toHaveBeenCalledTimes(3);
          esperaHasta = 0;
          fetchOag.mockClear();
          sinCuota = true;
          const agotada = await ejecutar('failed', 'Cuota de OAG agotada');
          // La primera página y, en cada uno de los 5 intentos, 4 peticiones.
          expect(fetchOag).toHaveBeenCalledTimes(21);
          expect(
            (await queue.getJob(agotada))?.data.avance?.pagina?.limitePagina,
          ).toBe(100);
          expect(await metrica()).toEqual(esperado);
          sinCuota = false;
          fetchOag.mockClear();
          await ejecutar('completed', undefined, agotada);
          expect(fetchOag).toHaveBeenCalledTimes(1);
          expect(fetchOag.mock.calls[0]?.[0]).toEqual(
            expect.stringContaining('Limit=100&After=pag2'),
          );
          expect(await metrica()).toEqual(esperado);
          sinCobertura = true;
          const idSinEstado = await ejecutar('completed');
          const soloSinEstado = [
            expect.objectContaining({
              otp15: null,
              vuelosTotales: 1,
              vuelosOperados: 0,
              vuelosElegiblesOtp: 0,
              vuelosSinEvidencia: 1,
              fuentes: ['OAG'],
            }),
          ];
          expect(await metrica()).toEqual(soloSinEstado);
          const sinEstado = await api
            .get('/administracion/vuelos')
            .query({
              fuente: 'OAG',
              origenId: origen.id,
              periodo,
              resultado: 'UNKNOWN',
            })
            .expect(200);
          expect(sinEstado.body).toMatchObject({
            datos: expect.arrayContaining([
              expect.objectContaining({
                ejecucionId: idSinEstado,
                estado: 'UNKNOWN',
              }),
            ]),
          });
          sinCobertura = false;
          await ejecutar('completed');
          for (const status of [401, 403]) {
            errorCredencial = status;
            fetchOag.mockClear();
            await ejecutar('failed', `OAG respondió HTTP ${status}`);
            expect(fetchOag).toHaveBeenCalledTimes(1);
            await api
              .post(endpoint + '/ejecutar')
              .send({})
              .expect(409);
            expect(await metrica()).toEqual(esperado);
            await configurarOag(config);
          }
          errorCredencial = undefined;
          sinCobertura = false;
          paginaTruncada = true;
          await ejecutar(
            'failed',
            'La paginación de OAG no coincide con el total',
          );
          expect(await metrica()).toEqual(esperado);
          paginaTruncada = false;
          faltanPaginas = true;
          await ejecutar(
            'failed',
            'La paginación de OAG no coincide con el número de páginas informado',
          );
          expect(await metrica()).toEqual(esperado);
          faltanPaginas = false;
          await ejecutar('completed');
          const bts = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'BTS'),
            estado: 'completed',
            iniciadoEn: dia('2026-11-01 00:00:00'),
            finalizadoEn: dia('2026-11-01 00:00:01'),
          });
          const poblacion = {
            origenId: origen.id,
            destinoId: destino.id,
            aerolineaId: aerolinea.id,
            periodo: periodo + '-01',
          };
          await tx.orm.public.MetricaRuta.where(poblacion).update({
            ejecucionId: bts.id,
            fuentes: ['BTS'],
            vuelosPuntuales: 0,
          });
          const previa = await metrica();
          const sinAutorizacion = await ejecutar('completed');
          expect(
            await tx.orm.public.Ejecucion.first({ id: sinAutorizacion }),
          ).toMatchObject({ filasProcesadas: 6, filasInsertadas: 6 });
          expect(await metrica()).toEqual(previa);
          expect(
            await tx.orm.public.MetricaRuta.first(poblacion),
          ).toMatchObject({
            ejecucionId: bts.id,
          });
          fallarAlPublicar = true;
          await ejecutar(
            'failed',
            'No se pudo publicar la ejecución OAG',
            undefined,
            [aerolinea.id],
          );
          fallarAlPublicar = false;
          expect(await metrica()).toEqual(previa);
          expect(
            await tx.orm.public.MetricaRuta.first(poblacion),
          ).toMatchObject({
            ejecucionId: bts.id,
          });
          await tx.orm.public.MetricaRuta.where(poblacion).update({
            ejecucionId: null,
          });
          await ejecutar('completed');
          expect(
            await tx.orm.public.MetricaRuta.first(poblacion),
          ).toMatchObject({
            ejecucionId: null,
            fuentes: ['BTS'],
            vuelosPuntuales: 0,
          });
          const nueva = await ejecutar('completed', undefined, undefined, [
            aerolinea.id,
          ]);
          expect(await metrica()).toEqual(esperado);
          expect(
            await tx.orm.public.MetricaRuta.first(poblacion),
          ).toMatchObject({
            ejecucionId: nueva,
          });
          const entrada = '/administracion/cargas-vuelos';
          await api.get(entrada).expect(200, {
            ultimoMesCerrado: periodo,
            coberturaMensual: 'Fixture mensual',
            ultimoMesMensual: '2026-09',
          });
          await api
            .post(entrada)
            .send({ alcance: 'mensual', origenId: origen.id })
            .expect(400);
          sinCobertura = true;
          const cargaPorTramo = await api
            .post(entrada)
            .send({
              alcance: 'tramo',
              origenId: origen.id,
              destinoId: destino.id,
            })
            .expect(201);
          const idPorTramo = (cargaPorTramo.body as { ejecucionId: string })
            .ejecucionId;
          expect(
            await tx.orm.public.EventoEjecucion.first({
              ejecucionId: idPorTramo,
              intento: 0,
              nivel: 'info',
            }),
          ).toMatchObject({
            mensaje: expect.stringContaining(
              `Carga OAG solicitada para ${periodo}`,
            ),
          });
          const trabajoPorTramo = await queue.getJob(idPorTramo);
          if (!trabajoPorTramo) throw new Error('Falta la carga por tramo');
          await trabajoPorTramo.waitUntilFinished(events, 5000);
          await app.get(RecuperacionOag).recuperar();
          expect(
            await tx.orm.public.Ejecucion.first({ id: idPorTramo }),
          ).toMatchObject({
            estado: 'completed',
            filasProcesadas: 1,
          });
          expect(await metrica()).toEqual(soloSinEstado);
          await configurarOag({
            pausado: false,
            periodo,
            tramos: [
              { origenId: origen.id, destinoId: destino.id },
              { origenId: destino.id, destinoId: origen.id },
            ],
          });
          probarMultiplesTramos = true;
          fetchOag.mockClear();
          sinCobertura = true;
          const multiple = await api
            .post(endpoint + '/ejecutar')
            .send({})
            .expect(201);
          const { ejecucionId } = multiple.body as { ejecucionId: string };
          const carga = await queue.getJob(ejecucionId);
          if (!carga) throw new Error('Falta la carga de varios tramos');
          await carga.waitUntilFinished(events, 5000);
          expect(consultasInversas).toBe(2);
          expect(fetchOag).toHaveBeenCalledTimes(3);
          await app.get(RecuperacionOag).recuperar();
          expect(
            (await api.get(endpoint + '/ejecuciones').expect(200)).body,
          ).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: ejecucionId,
                periodo,
                estado: 'completed',
              }),
            ]),
          );
        } finally {
          await worker.close();
          await app.close();
        }
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    } finally {
      await events.close();
      try {
        await queue.obliterate();
      } finally {
        await queue.close();
      }
      if (claveAnterior === undefined) delete process.env.OAG_SUBSCRIPTION_KEY;
      else process.env.OAG_SUBSCRIPTION_KEY = claveAnterior;
      if (limiteAnterior === undefined) delete process.env.OAG_PAGE_SIZE;
      else process.env.OAG_PAGE_SIZE = limiteAnterior;
      if (intervaloAnterior === undefined)
        delete process.env.OAG_MIN_REQUEST_INTERVAL_MS;
      else process.env.OAG_MIN_REQUEST_INTERVAL_MS = intervaloAnterior;
      jest.restoreAllMocks();
    }
  }, 15000);
});
