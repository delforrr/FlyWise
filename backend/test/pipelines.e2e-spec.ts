import { crearProcesos } from './helpers/procesos.js';
import { createDatabase } from '../src/infraestructura/postgres/db.js';
import { PrismaService } from '../src/infraestructura/postgres/prisma.service.js';
import { CrearProcesoDto } from '../src/ingesta/procesos/dto/proceso.dto.js';
import type { Queue } from 'bullmq';
import { servicioFixture } from './helpers/esquema-fixture.js';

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
        const prisma = {
          models: tx.orm.public,
          db: {
            orm: tx.orm,
            transaction: (work: (inner: typeof tx) => unknown) => work(tx),
          },
        } as unknown as PrismaService;
        const service = crearProcesos(prisma, queue as unknown as Queue);
        const dto: CrearProcesoDto = {
          nombre: 'Pipeline fixture',
          entidadDestino: 'aerolineas',
          conexion: {
            tipoFuente: 'http_stream',
            urlEndpoint:
              'https://raw.githubusercontent.com/jpatokal/openflights/master/data/airlines.dat',
            metodoHttp: 'GET',
            formatoDatos: 'csv',
            csvConCabecera: false,
          },
          mapeoEsquema: [
            {
              columnaOrigen: '0',
              campoDestino: 'idOpenflights',
              transform: 'to_number',
            },
            { columnaOrigen: '1', campoDestino: 'nombre' },
            { columnaOrigen: '3', campoDestino: 'iata' },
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
            service.crear({ ...dto, ...changes } as CrearProcesoDto),
          ).rejects.toThrow();
        }
        const proceso = await service.crear(dto);
        expect(proceso.pausado).toBe(true);
        await service.actualizar(proceso.id, { pausado: false });
        expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
          proceso.id,
          { pattern: '0 4 * * *', tz: 'UTC' },
          expect.objectContaining({ name: 'scheduled-pipeline' }),
        );
        const execution = await service.ejecutar(proceso.id);
        expect(execution).not.toBeNull();
        const job = await service.ejecucion(execution!.ejecucionId);
        expect(job.instantaneaConfiguracion).toMatchObject({
          mapeoEsquema: dto.mapeoEsquema,
        });
        await service.actualizar(proceso.id, {
          mapeoEsquema: [
            dto.mapeoEsquema[0],
            { columnaOrigen: '2', campoDestino: 'nombre' },
          ],
        });
        expect(
          (await service.ejecucion(job.id)).instantaneaConfiguracion,
        ).toEqual(job.instantaneaConfiguracion);
        await service.actualizar(proceso.id, { pausado: true });
        expect(queue.removeJobScheduler).toHaveBeenCalledWith(proceso.id);
        await expect(service.ejecutar(proceso.id)).rejects.toThrow(/pausado/);
        await service.archivar(proceso.id);
        expect((await service.ejecucion(job.id)).servicioId).toBe(proceso.id);
        await expect(service.ejecutar(proceso.id)).rejects.toThrow(
          /no encontrado/,
        );
        const another = await service.crear({
          ...dto,
          nombre: 'Queue failure fixture',
        });
        await service.actualizar(another.id, { pausado: false });
        queue.add.mockRejectedValueOnce(
          new Error('internal Redis credentials'),
        );
        await expect(service.ejecutar(another.id)).resolves.toMatchObject({
          ejecucionId: expect.any(String),
        });
        const pendiente = await tx.orm.public.Ejecucion.where({
          servicioId: another.id,
        }).firstOrThrow();
        expect(pendiente.estado).toBe('pending');
        expect(pendiente.mensajeError).toBeNull();
        await tx.orm.public.Servicio.where({ id: another.id }).update({
          expresionCron: 'invalid',
        });
        await expect(service.ejecutar(another.id)).rejects.toThrow(
          /Expresión cron/,
        );
        await tx.orm.public.Ejecucion.where({ id: job.id }).update({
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
        expect(await service.ejecucion(job.id)).toMatchObject({
          estado: 'failed',
          mensajeError:
            'La conexión con PostgreSQL se cerró durante la ingesta. Podés reintentar.',
        });
        expect(queue.removeJobScheduler).toHaveBeenCalledWith(another.id);
        const anac = await tx.orm.public.Ejecucion.create({
          servicioId: await servicioFixture(tx, 'ANAC'),
          estado: 'pending',
        });
        await tx.orm.public.MuestraDescartada.create({
          ejecucionId: anac.id,
          numeroFila: 2,
          motivo: 'Hora UTC inválida',
          muestraOriginal: '{"Matrícula":"LV-AAA","PAX":"120"}',
        });
        expect(await service.muestras(anac.id)).toMatchObject([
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
