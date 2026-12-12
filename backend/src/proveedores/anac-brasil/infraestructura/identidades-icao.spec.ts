import { unicosPorIcao } from './identidades-icao.repository.js';

describe('unicosPorIcao', () => {
  it('resuelve los códigos con un candidato y desempata por la aerolínea activa', () => {
    const ids = unicosPorIcao([
      { id: 'a', icao: 'GLO' },
      { id: 'b', icao: 'SWR', activa: true },
      { id: 'c', icao: 'SWR', activa: false },
      { id: 'd', icao: 'AMB', activa: true },
      { id: 'e', icao: 'AMB', activa: true },
      { id: 'f', icao: null },
    ]);
    expect([...ids]).toEqual([
      ['GLO', 'a'],
      ['SWR', 'b'],
    ]);
  });
});
