import { jest } from '@jest/globals';
import type { PopularidadRutasRepository } from '../../catalogo/rutas/popularidad-rutas.repository.js';
import { CampaniaOag } from './campania-oag.service.js';
import type { ConsumoOagService } from './consumo-oag.service.js';
import type { CampaniaOagRepository } from './infraestructura/campania-oag.repository.js';
import type { OagService } from './oag.service.js';

const aeropuerto = (id: string) => ({
  id,
  codigo: id,
  iata: id,
  paisId: 'ar',
  codigoIso: 'AR',
  conexiones: 1,
});

const LEJOS = '9999-01-01T00:00:00.000Z';

function armar({
  restantes = 1000,
  renuevaEn = LEJOS,
  ultima = {},
  pausado = false,
} = {}) {
  const historial = {
    servicioSistema: () => Promise.resolve({ pausado: false, periodo: '' }),
    coberturas: () => Promise.resolve([]),
    ultimaEjecucion: () => Promise.resolve(ultima),
    servicioActivo: () =>
      Promise.resolve(pausado ? null : { id: 's', actualizadoEn: 'a' }),
  } as unknown as CampaniaOagRepository;
  const popularidad = {
    leerPares: () =>
      Promise.resolve([
        {
          a: aeropuerto('AEP'),
          b: aeropuerto('COR'),
          aerolineas: 1,
          ida: true,
          vuelta: true,
        },
      ]),
  } as PopularidadRutasRepository;
  const consumo = {
    leer: () => Promise.resolve({ restantes, renuevaEn }),
  } as unknown as ConsumoOagService;
  const ejecutarMuestra = jest.fn<OagService['ejecutarMuestra']>(() =>
    Promise.resolve({ ejecucionId: 'e' }),
  );
  const campania = new CampaniaOag(historial, popularidad, consumo, {
    ejecutarMuestra,
  } as unknown as OagService);
  return { campania, ejecutarMuestra };
}

const servicio = { id: 's', actualizadoEn: 'a' };

describe('CampaniaOag', () => {
  it('abre una tanda con la ida y la vuelta, cada una con sus fechas', async () => {
    const { campania, ejecutarMuestra } = armar();
    await campania.abrirTanda('2026-12', servicio);

    expect(ejecutarMuestra.mock.calls[0][0]).toEqual([
      expect.objectContaining({ origenId: 'AEP', destinoId: 'COR' }),
      expect.objectContaining({ origenId: 'COR', destinoId: 'AEP' }),
    ]);
    expect(ejecutarMuestra.mock.calls[0][0][0].fechas).toHaveLength(3);
  });

  it('no abre una tanda si solo queda la reserva de llamadas', async () => {
    const { campania, ejecutarMuestra } = armar({ restantes: 100 });
    await expect(campania.abrirTanda('2026-12', servicio)).rejects.toThrow(
      'No hay nada para cargar',
    );
    expect(ejecutarMuestra).not.toHaveBeenCalled();
  });

  it('abre la tanda con la reserva si la cuota está por vencer', async () => {
    const { campania, ejecutarMuestra } = armar({
      restantes: 100,
      renuevaEn: new Date(0).toISOString(),
    });
    await expect(campania.resumen('2026-12')).resolves.toMatchObject({
      quedaPorCargar: true,
    });
    await campania.abrirTanda('2026-12', servicio);
    expect(ejecutarMuestra).toHaveBeenCalledTimes(1);
  });

  it('importar desde el panel abre la tanda aunque el servicio no tenga tramos fijos', async () => {
    const { campania, ejecutarMuestra } = armar();
    await expect(campania.importar('admin')).resolves.toEqual({
      ejecucionId: 'e',
    });
    expect(ejecutarMuestra).toHaveBeenCalledWith(
      expect.any(Array),
      { hasta: expect.any(Number) },
      { servicio, solicitanteId: 'admin' },
    );
  });

  it('importar con el servicio pausado lo informa y no pide nada', async () => {
    const { campania, ejecutarMuestra } = armar({ pausado: true });
    await expect(campania.importar('admin')).rejects.toThrow('pausado');
    expect(ejecutarMuestra).not.toHaveBeenCalled();
  });

  it('encadena el lote siguiente una sola vez', async () => {
    const { campania, ejecutarMuestra } = armar({
      ultima: {
        id: 'anterior',
        estado: 'completed',
        resultado: { tramos: [{ estado: 'completo' }] },
        instantaneaConfiguracion: {
          conexion: {
            periodo: '2026-12',
            campania: { hasta: Date.now() + 60_000 },
          },
        },
      },
    });
    await campania.continuar();
    await campania.continuar();

    expect(ejecutarMuestra).toHaveBeenCalledTimes(1);
  });
});

describe('CampaniaOag.esperaCuotaHasta', () => {
  const conEspera = (ms: number) =>
    new CampaniaOag(
      {} as CampaniaOagRepository,
      {} as PopularidadRutasRepository,
      { esperaMs: () => Promise.resolve(ms) } as unknown as ConsumoOagService,
      {} as OagService,
    );

  beforeEach(() =>
    jest.useFakeTimers().setSystemTime(new Date('2026-12-09T21:00:00Z')),
  );
  afterEach(() => jest.useRealTimers());

  it('devuelve el fin de la espera que pidió OAG, o null si puede llamarse ya', async () => {
    await expect(conEspera(3_600_000).esperaCuotaHasta()).resolves.toBe(
      '2026-12-09T22:00:00.000Z',
    );
    await expect(conEspera(0).esperaCuotaHasta()).resolves.toBeNull();
  });
});
