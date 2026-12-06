import { jest } from '@jest/globals';
import type {
  Ejecucion,
  EjecucionesRepository,
} from '../../ingesta/ejecuciones/ejecuciones.repository.js';
import { RecuperacionEjecuciones } from '../../ingesta/ejecuciones/recuperacion.js';
import type { EjecucionesBtsRepository } from './infraestructura/ejecuciones-bts.repository.js';
import { RecuperacionBts } from './recuperacion-bts.service.js';
import type { ColaBts } from './cola-bts.js';

describe('RecuperacionBts', () => {
  it('deja un evento al cerrar una ejecución que no conserva su mes', async () => {
    const fallar = jest.fn(() => Promise.resolve(true));
    const huerfana = {
      id: 'e1',
      estado: 'running',
      intento: 1,
      periodo: null,
      iniciadoEn: '2026-10-01 00:00:00',
    } as unknown as Ejecucion;
    const ejecuciones = {
      idsServicios: () => Promise.resolve([]),
    } as unknown as EjecucionesBtsRepository;
    const registro = {
      fallar,
      pagina: () => Promise.resolve([huerfana]),
    } as unknown as EjecucionesRepository;
    const service = new RecuperacionBts(
      {} as ColaBts,
      registro,
      new RecuperacionEjecuciones(registro),
      ejecuciones,
    );

    await service.recuperar();

    expect(fallar).toHaveBeenCalledWith(
      expect.objectContaining({
        ejecucionId: 'e1',
        mensaje: 'La ejecución BTS no conserva su mes',
      }),
    );
    // Sin `evento: false`, el núcleo registra el mensaje como evento de error.
    expect(fallar).toHaveBeenCalledWith(
      expect.not.objectContaining({ evento: false }),
    );
  });
});
