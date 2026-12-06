import { jest } from '@jest/globals';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { encolarOFallar, encolarORecuperar } from './encolado.js';

describe('Encolado de ejecuciones', () => {
  const logger = new Logger('prueba');
  const advertencia = jest
    .spyOn(logger, 'warn')
    .mockImplementation(() => undefined);
  const error = jest.spyOn(logger, 'error').mockImplementation(() => undefined);
  beforeEach(() => jest.clearAllMocks());

  describe('encolarOFallar', () => {
    it('responde 503 y deja la ejecución fallida si la cola no responde', async () => {
      const marcarFallida = jest.fn(() => Promise.resolve());
      const causa = new Error('Redis caído');
      await expect(
        encolarOFallar({
          logger,
          encolar: () => Promise.reject(causa),
          marcarFallida,
          mensaje: 'No fue posible encolar',
        }),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(marcarFallida).toHaveBeenCalledWith('No fue posible encolar');
      // La causa queda en el log: la respuesta no la expone.
      expect(error).toHaveBeenCalledWith('No fue posible encolar', causa.stack);
    });

    it('no marca nada si encola', async () => {
      const marcarFallida = jest.fn(() => Promise.resolve());
      await encolarOFallar({
        logger,
        encolar: () => Promise.resolve(),
        marcarFallida,
        mensaje: 'x',
      });
      expect(marcarFallida).not.toHaveBeenCalled();
    });
  });

  describe('encolarORecuperar', () => {
    it('acepta la solicitud y registra la causa del fallo', async () => {
      const causa = new Error('Redis caído');
      await expect(
        encolarORecuperar(logger, 'BTS 1', () => Promise.reject(causa)),
      ).resolves.toBeUndefined();
      expect(advertencia).toHaveBeenCalledWith(causa);
    });
  });
});
