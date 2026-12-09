import { proveedoresEtl, cargasArchivo } from './helpers/proveedores-etl.js';
import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import {
  ValidationPipe,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { Queue, QueueEvents, Worker, type Job } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import type { Server } from 'node:http';
import request from 'supertest';
import { disposableDatabase } from './helpers/disposable-database.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { JwtAuthGuard } from '../src/common/seguridad/jwt-auth.guard.js';
import { proveedoresImportacionCatalogo } from '../src/proveedores/catalogos/proveedores-catalogos.js';
import { ProcesosService } from '../src/ingesta/procesos/procesos.service.js';
import { proveedoresProcesos } from '../src/ingesta/procesos/proveedores-procesos.js';
import { ProximasEjecuciones } from '../src/ingesta/procesos/proximas-ejecuciones.js';
import { ProcesosController } from '../src/ingesta/procesos/procesos.controller.js';
import { RegistroEjecutores } from '../src/ingesta/procesos/registro-ejecutores.js';
import { ImportadorCatalogo } from '../src/proveedores/catalogos/importador-catalogo.service.js';
import { EjecucionCatalogoService } from '../src/proveedores/catalogos/ejecucion-catalogo.service.js';
import { ProcesosProcessor } from '../src/ingesta/procesos/procesos.processor.js';
import { ServiciosOperacionesService } from '../src/ingesta/procesos/servicios-operaciones.service.js';
import { opcionesMulter } from '../src/ingesta/procesos/cargas-archivo.js';
import { slugDeNombre } from '../src/ingesta/aplicacion/slug-servicio.js';
import { MulterModule } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';

describe('Carga manual de archivos en servicios de catálogo (HTTP, BullMQ y PostgreSQL)', () => {
  it('sube un CSV, lo importa por stream, lo borra al completar y rechaza usos inválidos', async () => {
    const db = disposableDatabase();
    const name = `flywise-archivo-${randomUUID()}`;
    const connection = {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
    };
    const queue = new Queue(name, { connection });
    const events = new QueueEvents(name, { connection });
    // Países y aeropuertos solo llegan de OurAirports: la carga manual usa aerolíneas.
    const aerolinea = `Aerolínea sintética ${randomUUID()}`;
    const idOpenflights = 900_000_000 + Math.floor(Math.random() * 1_000_000);
    const procesos: string[] = [];
    const ejecuciones: string[] = [];
    let worker: Worker | undefined;
    let app: INestApplication | undefined;
    try {
      const prisma = { db, models: db.orm.public } as PrismaService;
      const module = await Test.createTestingModule({
        imports: [MulterModule.register(opcionesMulter(new ConfigService()))],
        controllers: [ProcesosController],
        providers: [
          {
            provide: ProximasEjecuciones,
            useValue: {
              anotar: (servicios: object[]) => Promise.resolve(servicios),
            },
          },
          ...proveedoresEtl,
          ...proveedoresImportacionCatalogo,
          ImportadorCatalogo,
          EjecucionCatalogoService,
          ...proveedoresProcesos,
          { provide: PrismaService, useValue: prisma },
          { provide: getQueueToken('etl-queue'), useValue: queue },
          // Los servicios de catálogo no son de operaciones: devuelven null y siguen al pipeline.
          {
            provide: ServiciosOperacionesService,
            useValue: Object.fromEntries(
              [
                'ejecutar',
                'reintentar',
                'pausar',
                'archivar',
                'detalle',
                'guardar',
              ].map((metodo) => [metodo, () => null]),
            ),
          },
        ],
      })
        .overrideGuard(JwtAuthGuard)
        .useValue({
          canActivate(context: ExecutionContext) {
            context
              .switchToHttp()
              .getRequest<{ user: { rol: string } }>().user = { rol: 'ADMIN' };
            return true;
          },
        })
        .compile();
      app = module.createNestApplication();
      app.useGlobalPipes(
        new ValidationPipe({
          transform: true,
          whitelist: true,
          forbidNonWhitelisted: true,
        }),
      );
      await app.init();
      const pipelines = module.get(ProcesosService);
      const processor = new ProcesosProcessor(
        pipelines,
        module.get(ServiciosOperacionesService),
        module.get(RegistroEjecutores),
      );
      worker = new Worker(
        name,
        (job: Job<{ jobId: string; dataset: string }>) =>
          processor.process(job),
        { connection },
      );
      await events.waitUntilReady();
      const api = request(app.getHttpServer() as Server);
      const conexionArchivo = {
        tipoFuente: 'archivo',
        formatoDatos: 'csv',
        csvConCabecera: true,
      };
      const servicio = {
        nombre: `Aerolíneas por archivo ${name}`,
        entidadDestino: 'aerolineas',
        conexion: conexionArchivo,
        mapeoEsquema: [
          {
            columnaOrigen: 'id',
            campoDestino: 'idOpenflights',
            transform: 'to_number',
          },
          { columnaOrigen: 'nombre', campoDestino: 'nombre' },
        ],
        configuracionProgramacion: {
          expresionCron: '',
          tamanoLote: 1000,
          tiempoLimiteSegundos: 300,
          maximoReintentos: 1,
        },
      };

      // Un archivo no admite programación ni URL.
      await api
        .post('/etl/procesos')
        .send({
          ...servicio,
          configuracionProgramacion: {
            ...servicio.configuracionProgramacion,
            expresionCron: '0 4 * * *',
          },
        })
        .expect(400);
      await api
        .post('/etl/procesos')
        .send({
          ...servicio,
          conexion: {
            ...conexionArchivo,
            urlEndpoint: 'https://example.com/a.csv',
          },
        })
        .expect(400);

      const creado = (
        await api.post('/etl/procesos').send(servicio).expect(201)
      ).body as { id: string; slug: string };
      procesos.push(creado.id);
      // El slug sale del nombre, sin tildes; un nombre repetido recibe el siguiente libre.
      expect(creado.slug).toBe(slugDeNombre(servicio.nombre));
      expect(creado.slug).toMatch(/^aerolineas-por-archivo-/);
      const homonimo = (
        await api.post('/etl/procesos').send(servicio).expect(201)
      ).body as { id: string; slug: string };
      procesos.push(homonimo.id);
      expect(homonimo.slug).toBe(`${creado.slug}-2`);
      await api
        .patch(`/etl/procesos/${creado.id}`)
        .send({ pausado: false })
        .expect(200);

      // Sin archivo no se ejecuta; un formato ajeno se rechaza antes de guardarse.
      await api
        .post(`/etl/procesos/${creado.id}/ejecutar`)
        .send({})
        .expect(400);
      await api
        .post(`/etl/procesos/${creado.id}/archivo`)
        .attach('archivo', Buffer.from('MZ'), 'programa.exe')
        .expect(400);

      const antes = new Set(
        await readdir(cargasArchivo.directorio).catch(() => []),
      );
      const { ejecucionId } = (
        await api
          .post(`/etl/procesos/${creado.id}/archivo`)
          .attach(
            'archivo',
            Buffer.from(`id,nombre\n${idOpenflights},${aerolinea}\n`),
            'aerolineas.csv',
          )
          .expect(201)
      ).body as { ejecucionId: string };
      ejecuciones.push(ejecucionId);
      const job = await queue.getJob(ejecucionId);
      await job!.waitUntilFinished(events, 15000);

      expect(await pipelines.ejecucion(ejecucionId)).toMatchObject({
        estado: 'completed',
        filasProcesadas: 1,
        uriFuente: 'archivo:aerolineas.csv',
      });
      expect(
        await db.orm.public.Aerolinea.first({ nombre: aerolinea }),
      ).toBeTruthy();
      // El archivo se borró al completar: no quedan cargas nuevas en el directorio.
      const despues = (await readdir(cargasArchivo.directorio)).filter(
        (archivo) => !antes.has(archivo),
      );
      expect(despues).toEqual([]);
      // La instantánea guarda el identificador, nunca la ruta del servidor.
      const { instantaneaConfiguracion } =
        await pipelines.ejecucion(ejecucionId);
      expect(JSON.stringify(instantaneaConfiguracion)).not.toContain(
        cargasArchivo.directorio,
      );

      // Un servicio HTTP no acepta archivos.
      const http = (
        await api
          .post('/etl/procesos')
          .send({
            ...servicio,
            nombre: `Aerolíneas por URL ${name}`,
            conexion: {
              tipoFuente: 'http_stream',
              urlEndpoint:
                'https://raw.githubusercontent.com/flywise-test/aerolineas.csv',
              metodoHttp: 'GET',
              formatoDatos: 'csv',
              csvConCabecera: true,
            },
          })
          .expect(201)
      ).body as { id: string };
      procesos.push(http.id);
      await api
        .post(`/etl/procesos/${http.id}/archivo`)
        .attach('archivo', Buffer.from('id,nombre\n1,X\n'), 'aerolineas.csv')
        .expect(400);
      expect(
        (await readdir(cargasArchivo.directorio)).filter(
          (archivo) => !antes.has(archivo),
        ),
      ).toEqual([]);
    } finally {
      await worker?.close();
      await app?.close();
      await queue.obliterate({ force: true });
      await Promise.all([queue.close(), events.close()]);
      for (const ejecucionId of ejecuciones) {
        await db.orm.public.EventoEjecucion.where({
          ejecucionId,
        }).deleteAndCount();
        await db.orm.public.MuestraDescartada.where({
          ejecucionId,
        }).deleteAndCount();
        await db.orm.public.Ejecucion.where({ id: ejecucionId }).delete();
      }
      for (const id of procesos)
        await db.orm.public.Servicio.where({ id }).delete();
      const creada = await db.orm.public.Aerolinea.first({ nombre: aerolinea });
      if (creada) {
        await db.orm.public.IdentidadAerolinea.where({
          aerolineaId: creada.id,
        }).deleteAndCount();
        await db.orm.public.Aerolinea.where({ id: creada.id }).delete();
      }
      await db.close();
    }
  }, 60000);
});
