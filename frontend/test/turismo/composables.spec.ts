import { describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { useIndiceDestinos } from '../../app/features/turismo/composables/useIndiceDestinos';
import { createTurismoService } from '../../app/features/turismo/services/turismoService';
import { ciudadIndice } from './fixtures';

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

describe('useIndiceDestinos', () => {
  it('carga destacados y se recupera de un error con el reintento', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValueOnce(new Error('caído')).mockResolvedValueOnce([ciudadIndice('EZE', 'Buenos Aires')]));
    const indice = useIndiceDestinos('');
    await vi.waitFor(() => expect(indice.estadoDestacados.value).toBe('error'));
    await indice.cargarDestacados();
    expect(indice.estadoDestacados.value).toBe('success');
    expect(indice.destacados.value).toHaveLength(1);
  });

  it('busca desde dos caracteres y con menos vuelve al estado inicial', async () => {
    const fetcher = vi.fn().mockResolvedValue([ciudadIndice('MAD', 'Madrid')]);
    vi.stubGlobal('$fetch', fetcher);
    const termino = ref('');
    const indice = useIndiceDestinos(termino);
    expect(indice.estadoBusqueda.value).toBe('idle');
    termino.value = ' ma ';
    await vi.waitFor(() => expect(indice.estadoBusqueda.value).toBe('success'));
    expect(fetcher).toHaveBeenCalledWith('/api/destinos', expect.objectContaining({ query: { q: 'ma' } }));
    expect(indice.resultados.value).toHaveLength(1);
    termino.value = 'm';
    await nextTick();
    expect(indice.estadoBusqueda.value).toBe('idle');
    expect(indice.resultados.value).toEqual([]);
    expect(fetcher).not.toHaveBeenCalledWith('/api/destinos', expect.objectContaining({ query: { q: 'm' } }));
  });
});
