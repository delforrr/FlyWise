import { proveedoresEtl } from './helpers/proveedores-etl.js';
import { getQueueToken } from '@nestjs/bullmq';
import { Logger, ValidationPipe, type ExecutionContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import request from 'supertest';
import { ADAPTADOR_BTS } from '../src/proveedores/bts/adaptador/adaptador-bts.js';
import { CampaniaOag } from '../src/proveedores/oag/campania-oag.service.js';
import { ResolverAlcanceOag } from '../src/proveedores/oag/resolver-alcance-oag.js';
import { EjecutorOag } from '../src/proveedores/oag/ejecutor-oag.js';
import { EjecutorBts } from '../src/proveedores/bts/ejecutor-bts.js';
import { OagService } from '../src/proveedores/oag/oag.service.js';
import { JwtAuthGuard } from '../src/common/seguridad/jwt-auth.guard.js';
import { proveedoresBts } from '../src/proveedores/bts/bts.module.js';
import { CONSULTA_PUBLICACION_BTS } from '../src/proveedores/bts/publicacion-bts.service.js';
import { FiltroExcepcionesHttp } from '../src/common/filtros/http-exception.filter.js';
import { proveedoresImportacionCatalogo } from '../src/proveedores/catalogos/proveedores-catalogos.js';
import { ImportadorCatalogo } from '../src/proveedores/catalogos/importador-catalogo.service.js';
import { EjecucionCatalogoService } from '../src/proveedores/catalogos/ejecucion-catalogo.service.js';
import { ProcesosProcessor } from '../src/ingesta/procesos/procesos.processor.js';
import { ProximasEjecuciones } from '../src/ingesta/procesos/proximas-ejecuciones.js';
import { ProcesosController } from '../src/ingesta/procesos/procesos.controller.js';
import { ProcesosService } from '../src/ingesta/procesos/procesos.service.js';
import { proveedoresProcesos } from '../src/ingesta/procesos/proveedores-procesos.js';
import { CambiosMetricasRepository } from '../src/operaciones/otp/infraestructura/cambios-metricas.repository.js';
import { ServiciosOperacionesService } from '../src/ingesta/procesos/servicios-operaciones.service.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { VuelosRepository } from '../src/operaciones/vuelos/infraestructura/vuelos.repository.js';
import { VuelosService } from '../src/operaciones/vuelos/vuelos.service.js';
import { disposableDatabase } from './helpers/disposable-database.js';

describe('Programación de servicios con PostgreSQL y Redis', () => {
  it('reconcilia el scheduler, captura el alcance y omite y deduplica un disparo incompatible', async () => {
    const db = disposableDatabase();
    const id = randomUUID();
    const connection = {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
    };
    const cola = new Queue(`t13-etl-${id}`, { connection });
    const bts = new Queue(`t13-bts-${id}`, { connection });
    const eventos = new QueueEvents(cola.name, { connection });
    const usuario = await db.orm.public.Usuario.create({
      correo: `${id}@flywise.test`,
      hashContrasena: 'fixture',
      rol: 'ADMIN',
    });
    let rol = 'ADMIN';
    const modulo = await Test.createTestingModule({
      controllers: [ProcesosController],
      providers: [
        {
          provide: ProximasEjecuciones,
          useValue: {
            anotar: (servicios: object[]) => Promise.resolve(servicios),
          },
        },
        ...proveedoresProcesos,
        ServiciosOperacionesService,
        CambiosMetricasRepository,
        ...proveedoresEtl,
        ...proveedoresImportacionCatalogo,
        ImportadorCatalogo,
        EjecucionCatalogoService,
        ...proveedoresBts,
        // Todo mes figura publicado: el disparo carga el último mes cerrado, sin red.
        {
          provide: CONSULTA_PUBLICACION_BTS,
          useValue: () => Promise.resolve(true),
        },
        EjecutorBts,
        EjecutorOag,
        VuelosService,
        VuelosRepository,
        { provide: OagService, useValue: {} },
        { provide: ResolverAlcanceOag, useValue: {} },
        { provide: CampaniaOag, useValue: {} },
        { provide: ADAPTADOR_BTS, useValue: {} },
        { provide: getQueueToken('etl-queue'), useValue: cola },
        { provide: getQueueToken('bts-queue'), useValue: bts },
        { provide: PrismaService, useValue: { db, models: db.orm.public } },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          context
            .switchToHttp()
            .getRequest<{ user: { id: string; rol: string } }>().user = {
            id: usuario.id,
            rol,
          };
          return true;
        },
      })
      .compile();
    const app = modulo.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new FiltroExcepcionesHttp());
    const processor = new ProcesosProcessor(
      modulo.get(ProcesosService),
      modulo.get(ServiciosOperacionesService),
      modulo.get(EjecucionCatalogoService),
    );
    const worker = new Worker(
      cola.name,
      (job: Parameters<typeof processor.process>[0]) => processor.process(job),
      { connection },
    );
    const servicios: string[] = [];
    const avisos = jest.spyOn(Logger.prototype, 'warn');
    try {
      await app.init();
      await eventos.waitUntilReady();
      const api = request(app.getHttpServer() as Server);
      const base = '/etl/procesos';
      const datos = {
        proveedor: 'BTS',
        periodo: '2025-01',
        expresionCron: '0 8 15 * *',
        zonaHoraria: 'Asia/Tokyo',
        pausado: false,
      };
      for (const nombre of ['BTS programado A', 'BTS programado B']) {
        const creada = await api
          .post(`${base}/operaciones`)
          .send({ ...datos, nombre })
          .expect(201);
        expect(creada.body).toMatchObject({ pausado: true });
        const { id: servicio } = creada.body as { id: string };
        servicios.push(servicio);
        expect(await cola.getJobScheduler(servicio)).toBeUndefined();
        await api
          .patch(`${base}/${servicio}`)
          .send({ pausado: false })
          .expect(200);
      }
      const [primero, segundo] = servicios;
      await api
        .patch(`${base}/operaciones/${primero}`)
        .send({ ...datos, nombre: 'BTS editado', expresionCron: '30 9 16 * *' })
        .expect(200);
      await modulo.get(ProcesosService).onModuleInit();
      expect(
        (await cola.getJobSchedulers()).filter((fila) => fila.key === primero),
      ).toHaveLength(1);
      expect(await cola.getJobScheduler(primero)).toMatchObject({
        pattern: '30 9 16 * *',
        tz: 'Asia/Tokyo',
      });
      await api.patch(`${base}/${primero}`).send({ pausado: true }).expect(200);
      expect(await cola.getJobScheduler(primero)).toBeUndefined();
      await api
        .patch(`${base}/${primero}`)
        .send({ pausado: false })
        .expect(200);

      const ahora = Date.now();
      const disparar = async (
        servicio: string,
        jobId: string,
        timestamp: number,
      ) => {
        const datos = (await cola.getJobScheduler(servicio))?.template?.data;
        const job = await cola.add('scheduled-pipeline', datos, {
          jobId,
          timestamp,
        });
        const resultado: unknown = await job.waitUntilFinished(eventos, 10000);
        await job.remove();
        return resultado;
      };
      const manual = await api
        .post(`${base}/${segundo}/ejecutar`)
        .send({})
        .expect(201);
      const { ejecucionId: activa } = manual.body as { ejecucionId: string };
      expect(
        await db.orm.public.Ejecucion.firstOrThrow({ id: activa }),
      ).toMatchObject({
        instantaneaConfiguracion: { conexion: { periodo: '2025-01' } },
      });
      await disparar(primero, 'omitido', ahora);
      expect(avisos).toHaveBeenCalledWith(
        expect.objectContaining({
          motivo: 'cupo_ocupado',
          disparo: 'omitido',
          ejecucionActivaId: activa,
        }),
      );
      await disparar(primero, 'omitido-anterior', ahora - 60_000);
      expect(
        (await api.get(`${base}/${primero}/disparos-omitidos`).expect(200))
          .body,
      ).toEqual([
        expect.objectContaining({
          id: 'omitido-anterior',
          ejecucionActivaId: activa,
        }),
        expect.objectContaining({ id: 'omitido', ejecucionActivaId: activa }),
      ]);
      rol = 'OPERATOR';
      await api.get(`${base}/${primero}/disparos-omitidos`).expect(403);
      rol = 'ADMIN';
      expect(
        (await api.get(`${base}/${primero}/historial`).expect(200)).body,
      ).toEqual([]);
      await (await bts.getJob(activa))?.remove();
      await db.orm.public.Ejecucion.where({ id: activa }).update({
        estado: 'failed',
      });
      await disparar(primero, 'omitido', ahora);
      expect(
        (await api.get(`${base}/${primero}/historial`).expect(200)).body,
      ).toEqual([]);

      const [a, b] = await Promise.all([
        disparar(primero, 'exclusivo-a', ahora + 60_000),
        disparar(segundo, 'exclusivo-b', ahora + 60_000),
      ]);
      const aceptadas = [a, b].filter(Boolean) as { ejecucionId: string }[];
      expect(aceptadas).toHaveLength(1);
      expect(
        (await bts.getJobs(['wait'])).filter(({ name }) => name === 'mes'),
      ).toHaveLength(1);
      const programada = await db.orm.public.Ejecucion.firstOrThrow({
        id: aceptadas[0].ejecucionId,
      });
      const periodo = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Tokyo',
        year: 'numeric',
        month: '2-digit',
      }).formatToParts(new Date());
      const anio = Number(periodo.find(({ type }) => type === 'year')?.value);
      const mes = Number(periodo.find(({ type }) => type === 'month')?.value);
      const esperado = new Date(Date.UTC(anio, mes - 2, 1))
        .toISOString()
        .slice(0, 7);
      expect(programada.instantaneaConfiguracion).toMatchObject({
        conexion: { periodo: esperado },
        configuracionProgramacion: { zonaHoraria: 'Asia/Tokyo' },
      });
      await api
        .post(`/etl/ejecuciones/${activa}/reintentar`)
        .send({})
        .expect(409);
      await (await bts.getJob(programada.id))?.remove();
      await db.orm.public.Ejecucion.where({ id: programada.id }).update({
        estado: 'failed',
      });
      const servicioProgramado = programada.servicioId;
      await disparar(
        servicioProgramado,
        a ? 'exclusivo-a' : 'exclusivo-b',
        ahora + 60_000,
      );
      expect(await bts.getJob(programada.id)).toBeUndefined();
      expect(
        (await bts.getJobs(['wait'])).filter(({ name }) => name === 'mes'),
      ).toHaveLength(0);
      const repetida = await api
        .post(`/etl/ejecuciones/${programada.id}/reintentar`)
        .send({})
        .expect(201);
      const { ejecucionId: reintento } = repetida.body as {
        ejecucionId: string;
      };
      expect(
        await db.orm.public.Ejecucion.firstOrThrow({ id: reintento }),
      ).toMatchObject({
        instantaneaConfiguracion: { conexion: { periodo: esperado } },
      });
    } finally {
      avisos.mockRestore();
      await worker.close();
      await eventos.close();
      // Los disparos omitidos apuntan a la ejecución que los bloqueó, quizá de otro servicio: van primero.
      for (const estado of ['omitted', null] as const) {
        const filas = db.orm.public.Ejecucion.where((fila) =>
          fila.servicioId.in(servicios),
        );
        const ejecuciones = await (estado ? filas.where({ estado }) : filas)
          .select('id')
          .all();
        for (const { id } of ejecuciones) {
          await db.orm.public.EventoEjecucion.where({
            ejecucionId: id,
          }).deleteAndCount();
          await db.orm.public.Ejecucion.where({ id }).delete();
        }
      }
      for (const id of servicios)
        await db.orm.public.Servicio.where({ id }).delete();
      await db.orm.public.Usuario.where({ id: usuario.id }).delete();
      await app.close();
      await cola.obliterate();
      await bts.obliterate();
      await cola.close();
      await bts.close();
      await db.close();
    }
  }, 30000);
});
