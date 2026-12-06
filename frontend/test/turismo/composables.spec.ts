import { describe, expect, it, vi } from 'vitest';
import { useFichaDestino } from '../../app/features/turismo/composables/useFichaDestino';
import { useIndiceDestinos } from '../../app/features/turismo/composables/useIndiceDestinos';
import { createTurismoService } from '../../app/features/turismo/services/turismoService';
import { ciudadIndice, fichaFixture } from './fixtures';

describe('turismoService', () => {
  it('pide búsqueda, destacados y ficha con el origen opcional', async () => {
    const request = vi.fn().mockResolvedValue([]);
    const servicio = createTurismoService(request);
    await servicio.buscar('madrid');
    await servicio.destacados();
    await servicio.ficha('EZE', 'MIA');
    await servicio.ficha('EZE', null);
    expect(request.mock.calls.map(([ruta, opciones]) => [ruta, opciones.query])).toEqual([
      ['/destinos', { q: 'madrid' }],
      ['/destinos/destacados', undefined],
      ['/destinos/EZE', { origen: 'MIA' }],
      ['/destinos/EZE', { origen: undefined }],
    ]);
  });
});

describe('useFichaDestino', () => {
  it('carga la ficha y descarta la respuesta de una navegación anterior', async () => {
    const vieja = Promise.withResolvers<unknown>();
    const fetcher = vi.fn()
      .mockReturnValueOnce(vieja.promise)
      .mockResolvedValueOnce(fichaFixture());
    vi.stubGlobal('$fetch', fetcher);
    const destino = useFichaDestino();
    const primera = destino.cargar('MAD', null);
    await destino.cargar('EZE', 'MIA');
    vieja.resolve(fichaFixture({ ciudad: { ...fichaFixture().ciudad, nombre: 'Madrid' } }));
    await primera;
    expect(destino.estado.value).toBe('success');
    expect(destino.ficha.value?.ciudad.nombre).toBe('Buenos Aires');
    expect(fetcher).toHaveBeenLastCalledWith('/api/destinos/EZE', expect.objectContaining({ query: { origen: 'MIA' } }));
  });

  it('un 404 no se reintenta y una caída sí', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValueOnce({ statusCode: 404 }).mockRejectedValueOnce(new Error('502')));
    const destino = useFichaDestino();
    await destino.cargar('QQQ', null);
    expect(destino.estado.value).toBe('error');
    expect(destino.mensajeError.value).toMatch(/No encontramos/);
    expect(destino.puedeReintentar.value).toBe(false);
    await destino.cargar('EZE', null);
    expect(destino.puedeReintentar.value).toBe(true);
  });
});

describe('useIndiceDestinos', () => {
  it('carga destacados y marca el error', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValueOnce(new Error('caído')).mockResolvedValueOnce([ciudadIndice('EZE', 'Buenos Aires')]));
    const indice = useIndiceDestinos();
    await indice.cargarDestacados();
    expect(indice.estadoDestacados.value).toBe('error');
    await indice.cargarDestacados();
    expect(indice.estadoDestacados.value).toBe('success');
    expect(indice.destacados.value).toHaveLength(1);
  });

  it('busca desde dos caracteres y con menos vuelve al estado inicial', async () => {
    const fetcher = vi.fn().mockResolvedValue([ciudadIndice('MAD', 'Madrid')]);
    vi.stubGlobal('$fetch', fetcher);
    const indice = useIndiceDestinos();
    await indice.buscar(' ma ');
    expect(fetcher).toHaveBeenCalledWith('/api/destinos', expect.objectContaining({ query: { q: 'ma' } }));
    expect(indice.resultados.value).toHaveLength(1);
    await indice.buscar('m');
    expect(indice.estadoBusqueda.value).toBe('idle');
    expect(indice.resultados.value).toEqual([]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
