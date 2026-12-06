import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import type { ColaProcesos } from './cola-procesos.js';
import { ProgramacionProcesos } from './programacion-procesos.service.js';
import type { ServiciosRepository } from './servicios.repository.js';

describe('ProgramacionProcesos', () => {
  it('llama a Redis solo después de confirmar la transacción', async () => {
    let enTransaccion = false;
    const llamadas: [string, boolean][] = [];
    const registrar = (nombre: string) => () => {
      llamadas.push([nombre, enTransaccion]);
      return Promise.resolve(undefined);
    };
    const fila = {
      pausado: false,
      archivadoEn: null,
      expresionCron: '0 3 * * *',
      zonaHoraria: 'UTC',
      entidadDestino: 'paises',
      actualizadoEn: '2026-10-01 00:00:00',
    };
    const servicios = {
      conFilaBloqueada: (_id: string, calcular: (fila: object) => unknown) => {
        enTransaccion = true;
        try {
          return Promise.resolve(calcular(fila));
        } finally {
          enTransaccion = false;
        }
      },
    };
    const cola = {
      getJobScheduler: registrar('getJobScheduler'),
      upsertJobScheduler: registrar('upsertJobScheduler'),
      removeJobScheduler: registrar('removeJobScheduler'),
    };
    const service = new ProgramacionProcesos(
      servicios as unknown as ServiciosRepository,
      { queue: cola } as unknown as ColaProcesos,
    );

    await service.sincronizar('servicio-1');

    expect(llamadas).toEqual([
      ['getJobScheduler', false],
      ['upsertJobScheduler', false],
    ]);
  });

  it('registra la causa cuando no puede sincronizar la programación', async () => {
    const causa = new Error('Redis caído');
    const advertencia = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const servicios = { conFilaBloqueada: () => Promise.reject(causa) };
    const service = new ProgramacionProcesos(
      servicios as unknown as ServiciosRepository,
      {} as ColaProcesos,
    );
    try {
      await expect(service.sincronizar('servicio-1')).resolves.toBeUndefined();
      expect(advertencia).toHaveBeenCalledWith(causa);
    } finally {
      advertencia.mockRestore();
    }
  });
});
