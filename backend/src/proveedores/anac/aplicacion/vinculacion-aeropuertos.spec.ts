import {
  candidatoOaci,
  vincularAeropuertos,
  type VinculoAeropuerto,
} from './vinculacion-aeropuertos.js';

describe('Vinculación de aeropuertos ANAC', () => {
  it('traduce códigos locales sin leerlos como IATA', () => {
    expect(candidatoOaci('AER')).toBe('SABE');
    expect(candidatoOaci('SBGR')).toBe('SBGR');
    expect(candidatoOaci('AEP')).toBeNull();
  });

  it('no pisa vínculos existentes y exige coincidencia única', async () => {
    const guardados: VinculoAeropuerto[] = [];
    const cantidad = await vincularAeropuertos(
      {
        codigosPublicados: () => Promise.resolve(['AER', 'CBA', 'SBGR', 'XXX']),
        codigosResueltos: () => Promise.resolve(new Set(['CBA'])),
        aeropuertosActivos: () =>
          Promise.resolve([
            { id: 'aeroparque', icao: 'SABE' },
            { id: 'guarulhos-1', icao: 'SBGR' },
            { id: 'guarulhos-2', icao: 'SBGR' },
          ]),
        vincular: (vinculos) => {
          guardados.push(...vinculos);
          return Promise.resolve();
        },
      },
      '2026-10',
    );
    expect(cantidad).toBe(1);
    expect(guardados).toEqual([{ codigo: 'AER', aeropuertoId: 'aeroparque' }]);
  });
});
