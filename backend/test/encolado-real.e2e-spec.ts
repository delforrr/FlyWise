import { RegistroEjecutores } from '../src/ingesta/procesos/registro-ejecutores.js';
import { proveedoresEtl } from './helpers/proveedores-etl.js';
import { archivoCatalogo } from './helpers/catalogo-sintetico.js';
import { proveedoresImportacionCatalogo } from '../src/proveedores/catalogos/proveedores-catalogos.js';
import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { Queue, QueueEvents, Worker, Job } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { disposableDatabase } from './helpers/disposable-database.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { catalogSnapshot, mockCatalogHttp } from './helpers/catalog-http.js';
import type { ServiciosOperacionesService } from '../src/ingesta/procesos/servicios-operaciones.service.js';

const openCsvSource = await mockCatalogHttp(archivoCatalogo('airlines.dat'));
// Se carga después del mock para que use la fuente simulada.
const { EjecucionCatalogoService } =
  await import('../src/proveedores/catalogos/ejecucion-catalogo.service.js');
const { ImportadorCatalogo } =
  await import('../src/proveedores/catalogos/importador-catalogo.service.js');
const { ProcesosProcessor: ProcesosProcessor } =
  await import('../src/ingesta/procesos/procesos.processor.js');
const { ProcesosService } =
  await import('../src/ingesta/procesos/procesos.service.js');
const { proveedoresProcesos } =
  await import('../src/ingesta/procesos/proveedores-procesos.js');

describe('Encolado y reintento real (BullMQ y PostgreSQL)', () => {
  it('procesa un pipeline HTTP y conserva su historial al reintentar', async () => {
    const db = disposableDatabase();
    const name = `flywise-review-${randomUUID()}`;
    const connection = {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
    };
    const queue = new Queue(name, { connection });
    const events = new QueueEvents(name, { connection });
    const ids: string[] = [];
    let procesoId: string | undefined;
    let worker: Worker | undefined;
    try {
      const prisma = { db, models: db.orm.public } as PrismaService;
      const module = await Test.createTestingModule({
        providers: [
          ...proveedoresEtl,
          ...proveedoresImportacionCatalogo,
          ImportadorCatalogo,
          EjecucionCatalogoService,
          ...proveedoresProcesos,
          { provide: PrismaService, useValue: prisma },
          { provide: getQueueToken('etl-queue'), useValue: queue },
        ],
      }).compile();
      const pipelines = module.get(ProcesosService);
      const processor = new ProcesosProcessor(
        pipelines,
        {} as ServiciosOperacionesService,
        module.get(RegistroEjecutores),
      );
      worker = new Worker(
        name,
        (job: Job<{ jobId: string; dataset: string }>) =>
          processor.process(job),
        { connection },
      );
      await events.waitUntilReady();
      const snapshot = catalogSnapshot('aerolineas');
      const proceso = await pipelines.crear({
        nombre: `Catálogo de prueba ${name}`,
        entidadDestino: 'aerolineas',
        ...snapshot,
      });
      procesoId = proceso.id;
      await pipelines.actualizar(procesoId, { pausado: false });
      const first = (await pipelines.ejecutar(procesoId))!;
      ids.push(first.ejecucionId);
      const job = await queue.getJob(first.ejecucionId);
      expect(job).toBeDefined();
      await job!.waitUntilFinished(events, 15000);
      expect(await pipelines.ejecucion(first.ejecucionId)).toMatchObject({
        estado: 'completed',
        intento: 1,
        filasProcesadas: 3,
      });
      expect(await pipelines.eventos(first.ejecucionId)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ mensaje: 'Ingesta completada' }),
        ]),
      );
      const user = await db.orm.public.Usuario.create({
        correo: `${randomUUID()}@example.test`,
        hashContrasena: 'fixture',
      });
      try {
        const retry = await pipelines.reintentar(first.ejecucionId, user.id);
        ids.push(retry.ejecucionId);
        await (await queue.getJob(retry.ejecucionId))!.waitUntilFinished(
          events,
          15000,
        );
        expect(retry.ejecucionId).not.toBe(first.ejecucionId);
        expect(await pipelines.ejecucion(retry.ejecucionId)).toMatchObject({
          estado: 'completed',
          solicitanteId: user.id,
        });
        expect((await pipelines.ejecucion(first.ejecucionId)).estado).toBe(
          'completed',
        );
      } finally {
        await db.orm.public.Usuario.where({ id: user.id }).delete();
      }
      expect(openCsvSource).toHaveBeenCalledTimes(2);
      const huerfanaCatalogo = await db.orm.public.Ejecucion.create({
        servicioId: procesoId,
        estado: 'running',
        intento: 1,
        iniciadoEn: '2026-01-01 00:00:00',
        instantaneaConfiguracion: snapshot,
      });
      ids.push(huerfanaCatalogo.id);
      await pipelines.onModuleInit();
      const recuperada = await queue.getJob(huerfanaCatalogo.id);
      expect(recuperada?.opts.attempts).toBe(
        snapshot.configuracionProgramacion.maximoReintentos,
      );
      await recuperada!.waitUntilFinished(events, 15000);
      expect(await pipelines.ejecucion(huerfanaCatalogo.id)).toMatchObject({
        estado: 'completed',
        intento: 2,
        filasProcesadas: 3,
      });
      await recuperada!.remove();
      const agotada = await db.orm.public.Ejecucion.create({
        servicioId: procesoId,
        estado: 'running',
        intento: snapshot.configuracionProgramacion.maximoReintentos + 1,
        iniciadoEn: '2026-01-01 00:00:00',
        instantaneaConfiguracion: snapshot,
      });
      ids.push(agotada.id);
      await pipelines.onModuleInit();
      expect(await queue.getJob(huerfanaCatalogo.id)).toBeUndefined();
      expect(await queue.getJob(agotada.id)).toBeUndefined();
      expect(await pipelines.ejecucion(agotada.id)).toMatchObject({
        estado: 'failed',
        intento: agotada.intento,
      });
      expect(openCsvSource).toHaveBeenCalledTimes(3);
      await module.close();
    } finally {
      await worker?.close();
      await events.close();
      await queue.obliterate();
      await queue.close();
      for (const id of ids) {
        await db.orm.public.EventoEjecucion.where({
          ejecucionId: id,
        }).deleteAndCount();
        await db.orm.public.MuestraDescartada.where({
          ejecucionId: id,
        }).deleteAndCount();
        await db.orm.public.Ejecucion.where({ id }).delete();
      }
      if (procesoId)
        await db.orm.public.Servicio.where({ id: procesoId }).delete();
      await db.close();
    }
  }, 30000);
});
