import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { ColaCalentamiento } from './cola-calentamiento.js';
import { CalentamientoProcessor } from './calentamiento.processor.js';
import type { LecturasCacheService } from './lecturas-cache.service.js';
import type { OrquestadorCalentamiento } from './orquestador-calentamiento.js';

describe('ColaCalentamiento', () => {
  const add = jest.fn(() => Promise.resolve({}));
  let oyente: (dominio: 'metricas', generacion: number) => Promise<void>;
  const cache = {
    alInvalidar: (f: typeof oyente) => {
      oyente = f;
      return () => {};
    },
  } as unknown as LecturasCacheService;
  const cola = new ColaCalentamiento({ add } as unknown as Queue, cache);

  beforeEach(() => {
    add.mockClear();
    cola.onModuleInit();
  });

  it('encola calentar-cache con jobId determinístico por generación y reintentos con backoff', async () => {
    await oyente('metricas', 7);
    await oyente('metricas', 7);
    expect(add).toHaveBeenCalledTimes(2);
    const [nombre, datos, opciones] = add.mock.calls[0] as unknown as [
      string,
      unknown,
      { jobId: string; attempts: number; backoff: { type: string } },
    ];
    expect(nombre).toBe('calentar-cache');
    expect(datos).toEqual({ dominio: 'metricas', generacion: 7 });
    expect(opciones.jobId).toBe('calentar-metricas-7');
    expect(opciones.jobId).not.toContain(':');
    expect(opciones.attempts).toBe(3);
    expect(opciones.backoff.type).toBe('exponential');
  });

  it('si Redis rechaza el encolado no propaga el error', async () => {
    add.mockRejectedValueOnce(new Error('Redis caído'));
    jest.spyOn(cola['logger'], 'warn').mockImplementation(() => {});
    await expect(oyente('metricas', 1)).resolves.toBeUndefined();
  });
});

describe('CalentamientoProcessor', () => {
  const calentar = jest.fn(() => Promise.resolve({ claves: 5 }));
  const procesar = (generacionVigente: number, generacionJob: number) =>
    new CalentamientoProcessor(
      { calentar } as unknown as OrquestadorCalentamiento,
      {
        generacion: () => Promise.resolve(generacionVigente),
      } as unknown as LecturasCacheService,
    ).process({
      data: { dominio: 'metricas', generacion: generacionJob },
    } as never);

  beforeEach(() => {
    calentar.mockClear();
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('calienta cuando el job corresponde a la generación vigente', async () => {
    await procesar(4, 4);
    expect(calentar).toHaveBeenCalledTimes(1);
  });

  it('omite un job sustituido por una invalidación posterior', async () => {
    expect(await procesar(5, 4)).toEqual({ omitido: true });
    expect(calentar).not.toHaveBeenCalled();
  });
});
