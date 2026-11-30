import { Logger } from '@nestjs/common';
import { mockCollection } from '../../test/helpers/prisma-mock.js';
import { EtlProcessor } from './etl.processor.js';
import { CatalogImportService } from './catalog-import.service.js';
import { PipelinesService } from './pipelines.service.js';
import { PrismaService } from '../infrastructure/postgres/prisma.service.js';
import type { ServiciosOperacionesService } from './servicios-operaciones.service.js';

describe('EtlProcessor', () => {
  const ejecuciones = mockCollection();
  const eventos = mockCollection();
  const importCatalog = jest.fn();
  const run = jest.fn();
  const cerrarCargaLocal = jest.fn();
  const config = {
    conexion: {},
    configuracionProgramacion: { tiempoLimiteSegundos: 300 },
  };
  const validateConfiguration = jest.fn().mockResolvedValue(config);
  const record = {
    fuente: 'aeropuertos',
    estado: 'pending',
    intento: 0,
    instantaneaConfiguracion: config,
  };
  const processor = new EtlProcessor(
    { importCatalog } as unknown as CatalogImportService,
    {
      models: { EjecucionEtl: ejecuciones, EventoEjecucionEtl: eventos },
    } as unknown as PrismaService,
    {
      run,
      cerrarCargaLocal,
      validateConfiguration,
    } as unknown as PipelinesService,
    {} as ServiciosOperacionesService,
  );
  const crearJob = (dataset = 'aeropuertos') =>
    ({
      name: 'process-dataset',
      attemptsMade: 0,
      data: { jobId: 'job-1', dataset },
    }) as Parameters<EtlProcessor['process']>[0];
  const job = crearJob();
  beforeEach(() => {
    jest.clearAllMocks();
    ejecuciones.firstOrThrow.mockResolvedValue(record);
    ejecuciones.update.mockResolvedValue(record);
    importCatalog.mockResolvedValue({
      total: 3,
      processed: 2,
      inserted: 1,
      discarded: 1,
    });
  });
  it('clears intento counters and imports the configured source', async () => {
    await expect(processor.process(job)).resolves.toEqual({
      success: true,
      filasProcesadas: 2,
      filasInsertadas: 1,
      filasDescartadas: 1,
    });
    expect(importCatalog).toHaveBeenCalledWith(
      'aeropuertos',
      expect.objectContaining({ pipe: expect.any(Function) }),
      'job-1',
      config,
      1,
    );
    expect(ejecuciones.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        filasTotales: 0,
        filasProcesadas: 0,
        filasInsertadas: 0,
        filasDescartadas: 0,
        finalizadoEn: null,
        checksumFuente: null,
      }),
    );
    expect(ejecuciones.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ estado: 'completed' }),
    );
  });
  it('rejects old local jobs permanently before opening a source', async () => {
    const local = { ...record, instantaneaConfiguracion: null };
    ejecuciones.firstOrThrow.mockResolvedValueOnce(local);
    await expect(processor.process(crearJob('all'))).rejects.toMatchObject({
      name: 'UnrecoverableError',
    });
    expect(cerrarCargaLocal).toHaveBeenCalledWith(local);
    expect(importCatalog).not.toHaveBeenCalled();
  });

  it('does not silently complete unsupported datasets', async () => {
    ejecuciones.firstOrThrow.mockResolvedValueOnce({
      ...record,
      fuente: 'unknown',
    });
    await expect(processor.process(crearJob('unknown'))).rejects.toThrow();
    expect(importCatalog).not.toHaveBeenCalled();
    expect(ejecuciones.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ estado: 'failed' }),
    );
  });
  it.each([
    ['42703', 'column "vuelos_sin_evidencia" does not exist', true],
    ['42P01', 'relation "identidades_aerolinea_fuente" does not exist', true],
    [undefined, 'password=secret', false],
  ])(
    'logs only schema error details (%s)',
    async (sqlState, detalle, visible) => {
      const log = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      importCatalog.mockRejectedValueOnce(
        Object.assign(new Error(detalle), { sqlState }),
      );
      try {
        await expect(processor.process(job)).rejects.toThrow(
          /^Falló la lectura/,
        );
        expect(ejecuciones.update).toHaveBeenLastCalledWith(
          expect.objectContaining({
            estado: 'failed',
            mensajeError: expect.not.stringContaining(detalle),
          }),
        );
        expect(log).toHaveBeenCalledWith(
          visible
            ? expect.stringContaining(`[PostgreSQL ${sqlState}] ${detalle}`)
            : expect.not.stringContaining(detalle),
        );
      } finally {
        log.mockRestore();
      }
    },
  );
  it('scheduled invocations capture a new execution through the proceso service', async () => {
    await processor.process({
      ...job,
      id: 'disparo-1',
      name: 'scheduled-pipeline',
      data: {
        pipelineId: 'proceso-1',
        plan: {
          expresionCron: '0 4 * * *',
          zonaHoraria: 'UTC',
          revision: 'revision',
        },
      },
    } as unknown as typeof job);
    expect(run).toHaveBeenCalledWith('proceso-1', undefined, {
      id: 'disparo-1',
      expresionCron: '0 4 * * *',
      zonaHoraria: 'UTC',
      revision: 'revision',
    });
  });
});
