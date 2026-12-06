import { jest } from '@jest/globals';
import { ProcesosProcessor } from './procesos.processor.js';
import type { ProcesosService } from './procesos.service.js';
import type { RegistroEjecutores } from './registro-ejecutores.js';
import type { ServiciosOperacionesService } from './servicios-operaciones.service.js';

describe('ProcesosProcessor', () => {
  const ejecutar = jest.fn();
  const procesar = jest.fn();
  const processor = new ProcesosProcessor(
    { ejecutar } as unknown as ProcesosService,
    {} as ServiciosOperacionesService,
    {
      catalogo: () => ({ procesar }),
    } as unknown as RegistroEjecutores,
  );
  const trabajo = (nombre: string, data: unknown, extra = {}) =>
    ({
      name: nombre,
      attemptsMade: 0,
      opts: { attempts: 3 },
      data,
      ...extra,
    }) as unknown as Parameters<ProcesosProcessor['process']>[0];
  beforeEach(() => jest.clearAllMocks());

  it('delega la ingesta de catálogo con los intentos de la cola', async () => {
    await processor.process(
      trabajo('process-dataset', {
        jobId: 'job-1',
        dataset: 'paises',
        intentoBase: 1,
      }),
    );
    expect(procesar).toHaveBeenCalledWith({
      ejecucionId: 'job-1',
      dataset: 'paises',
      intentoBase: 1,
      intentoEnCola: 1,
      maximo: 3,
    });
  });

  it('rechaza un trabajo sin ejecución', async () => {
    await expect(
      processor.process(trabajo('process-dataset', { dataset: 'paises' })),
    ).rejects.toThrow('no indica su ejecución');
    expect(procesar).not.toHaveBeenCalled();
  });

  it('los disparos programados crean una ejecución nueva en el servicio', async () => {
    await processor.process(
      trabajo(
        'scheduled-pipeline',
        {
          pipelineId: 'proceso-1',
          plan: {
            expresionCron: '0 4 * * *',
            zonaHoraria: 'UTC',
            revision: 'revision',
          },
        },
        { id: 'disparo-1' },
      ),
    );
    expect(ejecutar).toHaveBeenCalledWith('proceso-1', undefined, {
      id: 'disparo-1',
      expresionCron: '0 4 * * *',
      zonaHoraria: 'UTC',
      revision: 'revision',
    });
  });
});
