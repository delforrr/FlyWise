import type { LecturaColas } from '../monitoreo/lectura-colas.js';
import { ProximasEjecuciones } from './proximas-ejecuciones.js';

describe('ProximasEjecuciones', () => {
  const lectura = (proximas: Promise<Map<string, Date>>) =>
    ({
      conteos: jest.fn(),
      proximasEjecuciones: jest.fn().mockReturnValue(proximas),
    }) satisfies LecturaColas;

  it('agrega la próxima ejecución real de cada servicio programado', async () => {
    const fecha = new Date('2026-12-07T03:00:00.000Z');
    const proximas = new ProximasEjecuciones(
      lectura(Promise.resolve(new Map([['a', fecha]]))),
    );
    expect(await proximas.anotar([{ id: 'a' }, { id: 'b' }])).toEqual([
      { id: 'a', proximaEjecucion: '2026-12-07T03:00:00.000Z' },
      { id: 'b', proximaEjecucion: null },
    ]);
  });

  it('con Redis caído devuelve los servicios sin fecha en lugar de fallar', async () => {
    const proximas = new ProximasEjecuciones(
      lectura(Promise.reject(new Error('sin Redis'))),
    );
    expect(await proximas.anotar([{ id: 'a' }])).toEqual([
      { id: 'a', proximaEjecucion: null },
    ]);
  });
});
