import { jest } from '@jest/globals';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CARGA_NO_DISPONIBLE, CargasArchivo } from './cargas-archivo.js';

describe('CargasArchivo', () => {
  it('registra la causa cuando la carga ya no se puede abrir', async () => {
    const advertencia = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const cargas = new CargasArchivo(new ConfigService());
    try {
      await expect(cargas.leer('a'.repeat(32))).rejects.toThrow(
        CARGA_NO_DISPONIBLE,
      );
      expect(advertencia).toHaveBeenCalledWith(
        expect.objectContaining({ code: 'ENOENT' }),
      );
    } finally {
      advertencia.mockRestore();
    }
  });
});
