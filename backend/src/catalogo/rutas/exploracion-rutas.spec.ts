import { ExploracionRutas } from './exploracion-rutas.js';
import type { ExploracionRutasRepository } from './exploracion-rutas.repository.js';

describe('ExploracionRutas.explorar', () => {
  it('limita por enlaces, no por ofertas', async () => {
    const candidatas = [
      { id: '1', ruta: { origenId: 'eze', destinoId: 'mad' } },
      { id: '2', ruta: { origenId: 'eze', destinoId: 'mad' } },
      { id: '3', ruta: { origenId: 'eze', destinoId: 'cor' } },
    ];
    const ofertasConDetalle = jest.fn().mockResolvedValue([]);
    const repository = {
      rutasDelPar: () => Promise.resolve(undefined),
      candidatas: () => Promise.resolve(candidatas),
      cantidadesDeRutas: () => Promise.resolve(new Map()),
      ofertasConDetalle,
      distanciasKm: () => Promise.resolve(new Map()),
    } as unknown as ExploracionRutasRepository;

    await new ExploracionRutas(repository, {} as never).explorar({
      origenId: 'eze',
      limit: 2,
    });

    expect(ofertasConDetalle).toHaveBeenCalledWith(['1', '2', '3']);
  });
});
