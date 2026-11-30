import { createDatabase } from '../src/infrastructure/postgres/db.js';
import { PrismaService } from '../src/infrastructure/postgres/prisma.service.js';
import { PipelinesService } from '../src/etl/pipelines.service.js';
import { CreatePipelineDto } from '../src/etl/dto/pipeline.dto.js';
import type { Queue } from 'bullmq';

// Real JSON persistence and constraints, with only the Redis enqueue boundary replaced.
describe('Pipeline persistence and immutable execution configuration', () => {
  const db = createDatabase();
  afterAll(async () => {
    await db.close();
  });
  it('keeps captured mappings, schedules natively, archives without losing audit, and handles enqueue failures', async () => {
    const rollback = new Error('rollback proceso verification');
    try {
      await db.transaction(async (tx) => {
        const queue = {
          add: jest.fn().mockResolvedValue({}),
          upsertJobScheduler: jest.fn(),
          removeJobScheduler: jest.fn(),
          setGlobalConcurrency: jest.fn(),
          getJobScheduler: jest.fn().mockResolvedValue({}),
          getJob: jest.fn(),
        };
        const service = new PipelinesService(
          {
            models: tx.orm.public,
            db: {
              transaction: (work: (inner: typeof tx) => unknown) => work(tx),
            },
          } as unknown as PrismaService,
          queue as unknown as Queue,
        );
        const dto: CreatePipelineDto = {
          nombre: 'Pipeline fixture',
          nombreConjunto: 'paises',
          entidadDestino: 'paises',
          conexion: {
            tipoFuente: 'http_stream',
            urlEndpoint:
              'https://raw.githubusercontent.com/jpatokal/openflights/master/data/countries.dat',
            metodoHttp: 'GET',
            formatoDatos: 'csv',
            csvConCabecera: false,
          },
          mapeoEsquema: [
            { columnaOrigen: '0', campoDestino: 'nombre' },
            { columnaOrigen: '1', campoDestino: 'codigoIso' },
          ],
          configuracionProgramacion: {
            expresionCron: '0 4 * * *',
            tamanoLote: 2000,
            tiempoLimiteSegundos: 300,
            maximoReintentos: 2,
          },
        };
        for (const changes of [
          {
            conexion: {
              ...dto.conexion,
              headers: [{ key: 'Authorization', value: 'secret' }],
            },
          },
          {
            conexion: {
              ...dto.conexion,
              urlEndpoint: 'https://user:password@example.test/file',
            },
          },
          {
            configuracionProgramacion: {
              ...dto.configuracionProgramacion,
              tamanoLote: 999,
            },
          },
          {
            configuracionProgramacion: {
              ...dto.configuracionProgramacion,
              maximoReintentos: -1,
            },
          },
        ]) {
          await expect(
            service.create({ ...dto, ...changes } as CreatePipelineDto),
          ).rejects.toThrow();
        }
        const proceso = await service.create(dto);
        expect(proceso.pausado).toBe(true);
        await service.update(proceso.id, { pausado: false });
        expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
          proceso.id,
          { pattern: '0 4 * * *', tz: 'UTC' },
          expect.objectContaining({ name: 'scheduled-pipeline' }),
        );
        const execution = await service.run(proceso.id);
        expect(execution).not.toBeNull();
        const job = await service.job(execution!.ejecucionId);
        expect(job.instantaneaConfiguracion).toMatchObject({
          mapeoEsquema: dto.mapeoEsquema,
        });
        await service.update(proceso.id, {
          mapeoEsquema: [{ columnaOrigen: '1', campoDestino: 'nombre' }],
        });
        expect((await service.job(job.id)).instantaneaConfiguracion).toEqual(
          job.instantaneaConfiguracion,
        );
        await service.update(proceso.id, { pausado: true });
        expect(queue.removeJobScheduler).toHaveBeenCalledWith(proceso.id);
        await expect(service.run(proceso.id)).rejects.toThrow(/pausado/);
        await service.archive(proceso.id);
        expect((await service.job(job.id)).procesoId).toBe(proceso.id);
        await expect(service.run(proceso.id)).rejects.toThrow(/no encontrado/);
        const another = await service.create({
          ...dto,
          nombre: 'Queue failure fixture',
        });
        await service.update(another.id, { pausado: false });
        queue.add.mockRejectedValueOnce(
          new Error('internal Redis credentials'),
        );
        await expect(service.run(another.id)).resolves.toMatchObject({
          ejecucionId: expect.any(String),
        });
        const pendiente = await tx.orm.public.EjecucionEtl.where({
          procesoId: another.id,
        }).firstOrThrow();
        expect(pendiente.estado).toBe('pending');
        expect(pendiente.mensajeError).toBeNull();
        await tx.orm.public.ProcesoEtl.where({ id: another.id }).update({
          configuracionProgramacion: {
            ...dto.configuracionProgramacion,
            expresionCron: 'invalid',
          },
        });
        await expect(service.run(another.id)).rejects.toThrow(/Expresión cron/);
        await tx.orm.public.EjecucionEtl.where({ id: job.id }).update({
          estado: 'running',
          iniciadoEn: '2026-11-09 14:44:05',
        });
        queue.getJob.mockImplementation((id: string) =>
          Promise.resolve(
            id === job.id
              ? {
                  getState: jest.fn().mockResolvedValue('failed'),
                  failedReason: 'Postgres client is closed',
                }
              : { getState: jest.fn().mockResolvedValue('active') },
          ),
        );
        await expect(service.onModuleInit()).resolves.toBeUndefined();
        expect(await service.job(job.id)).toMatchObject({
          estado: 'failed',
          mensajeError:
            'La conexión con PostgreSQL se cerró durante la ingesta. Podés reintentar.',
        });
        expect(queue.removeJobScheduler).toHaveBeenCalledWith(another.id);
        const anac = await tx.orm.public.EjecucionEtl.create({
          fuente: 'ANAC',
          estado: 'pending',
        });
        await tx.orm.public.MuestraDescartadaEtl.create({
          ejecucionId: anac.id,
          numeroFila: 2,
          motivo: 'Hora UTC inválida',
          muestraOriginal: '{"Matrícula":"LV-AAA","PAX":"120"}',
        });
        expect(await service.samples(anac.id)).toMatchObject([
          { numeroFila: 2, motivo: 'Hora UTC inválida', muestraOriginal: '' },
        ]);
        throw rollback;
      });
      throw new Error('Expected rollback');
    } catch (error) {
      if (error !== rollback) throw error;
    }
  });
});
