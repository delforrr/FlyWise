import { proveedoresEtl } from './helpers/proveedores-etl.js';
import { archivoCatalogo } from './helpers/catalogo-sintetico.js';
import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { Queue, QueueEvents, Worker } from 'bullmq';
import { randomUUID } from 'node:crypto';
import {
  createDatabase,
  type Transaction,
} from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { proveedoresImportacionCatalogo } from '../src/proveedores/catalogos/proveedores-catalogos.js';
import { catalogSnapshot, mockCatalogHttp } from './helpers/catalog-http.js';
import { ServiciosOperacionesService } from '../src/ingesta/procesos/servicios-operaciones.service.js';
import { servicioFixture } from './helpers/esquema-fixture.js';

await mockCatalogHttp(archivoCatalogo('airlines.dat'));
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

describe('Attempt audit (real BullMQ and PostgreSQL)', () => {
  const db = createDatabase();
  afterAll(() => db.close());
  it.each(['failed', 'stalled'] as const)(
    'preserves a committed attempt after %s Redis delivery',
    async (recovery) => {
      const nombre = `flywise-validation-${randomUUID()}`;
      const conexion = {
        host: process.env.REDIS_HOST ?? 'localhost',
        port: Number(process.env.REDIS_PORT ?? 6379),
      };
      const queue = new Queue(nombre, { connection: conexion });
      const eventos = new QueueEvents(nombre, { connection: conexion });
      let worker: Worker<{ jobId: string; dataset: string }> | undefined;
      let recoveredWorker:
        Worker<{ jobId: string; dataset: string }> | undefined;
      let firstPersisted!: () => void;
      const firstPersistence = new Promise<void>((resolve) => {
        firstPersisted = resolve;
      });
      const rollback = new Error('rollback intento fixtures');
      try {
        await eventos.waitUntilReady();
        await db.transaction(async (tx) => {
          const module = await Test.createTestingModule({
            providers: [
              ...proveedoresEtl,
              ...proveedoresImportacionCatalogo,
              ImportadorCatalogo,
              EjecucionCatalogoService,
              ProcesosProcessor,
              ...proveedoresProcesos,
              { provide: ServiciosOperacionesService, useValue: {} },
              { provide: getQueueToken('etl-queue'), useValue: queue },
              {
                provide: PrismaService,
                useValue: {
                  models: tx.orm.public,
                  db: {
                    orm: tx.orm,
                    raw: tx.raw,
                    query: tx.query.bind(tx),
                    execute: tx.execute.bind(tx),
                    transaction: async <T>(
                      work: (inner: Transaction) => Promise<T>,
                    ) => work(tx),
                  },
                },
              },
            ],
          }).compile();
          const processor = module.get(ProcesosProcessor);
          worker = new Worker<{ jobId: string; dataset: string }>(
            nombre,
            async (job) => {
              const result = await processor.process(job);
              if (recovery === 'stalled') {
                firstPersisted();
                await new Promise<void>(() => {});
              }
              if (job.attemptsMade === 0)
                throw new Error('simulated delivery failure after persistence');
              return result;
            },
            { connection: conexion, lockDuration: 1000, stalledInterval: 500 },
          );
          const record = await tx.orm.public.Ejecucion.create({
            servicioId: await servicioFixture(tx, 'aerolineas'),
            estado: 'pending',
            instantaneaConfiguracion: { ...catalogSnapshot('aerolineas') },
          });
          const job = await queue.add(
            'process-dataset',
            { jobId: record.id, dataset: 'aerolineas' },
            { attempts: 2 },
          );
          if (recovery === 'stalled') {
            await firstPersistence;
            await worker.close(true);
            recoveredWorker = new Worker<{ jobId: string; dataset: string }>(
              nombre,
              async (job) => processor.process(job),
              { connection: conexion, stalledInterval: 500 },
            );
          }
          await job.waitUntilFinished(eventos, 60000);
          const service = module.get(ProcesosService);
          expect(await service.ejecucion(record.id)).toMatchObject({
            intento: 1,
            filasTotales: 4,
            filasDescartadas: 1,
          });
          expect(await service.muestras(record.id)).toEqual([
            expect.objectContaining({ intento: 1 }),
          ]);
          expect(await service.muestras(record.id, 1)).toEqual([
            expect.objectContaining({ intento: 1 }),
          ]);
          expect(
            (await service.eventos(record.id)).map((e) => e.intento),
          ).toEqual(expect.arrayContaining([1]));
          expect(await service.eventos(record.id)).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                intento: 1,
                mensaje: 'Inicio del intento 1',
              }),
            ]),
          );
          await worker.close();
          await recoveredWorker?.close();
          throw rollback;
        });
      } catch (error) {
        if (error !== rollback) throw error;
      } finally {
        await worker?.close();
        await recoveredWorker?.close(true);
        await eventos.close();
        await queue.obliterate();
        await queue.close();
      }
    },
    90000,
  );
});
