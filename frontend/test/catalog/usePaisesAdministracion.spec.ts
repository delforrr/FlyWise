import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick } from 'vue';
import { flushPromises } from '@vue/test-utils';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));
const { usePaisesAdministracion } = await import('../../app/features/catalog/composables/usePaisesAdministracion');

afterEach(() => { vi.useRealTimers(); });

const consultas = () => request.mock.calls.map(([, opciones]) => opciones.query);

describe('usePaisesAdministracion', () => {
  it('pagina, agrupa la búsqueda y vuelve a la primera página con una sola lectura', async () => {
    vi.useFakeTimers();
    request.mockReset().mockResolvedValue({ datos: [{ id: 'ar', nombre: 'Argentina' }], total: 60 });
    const scope = effectScope();
    const paises = scope.run(() => usePaisesAdministracion())!;
    await paises.cargar();
    expect(paises.paises.value).toEqual([{ id: 'ar', nombre: 'Argentina' }]);
    paises.pagina.value = 3;
    await nextTick();
    paises.busqueda.value = 'Ar';
    await vi.advanceTimersByTimeAsync(100);
    paises.busqueda.value = ' Arg ';
    await vi.advanceTimersByTimeAsync(249);
    expect(consultas()).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    await flushPromises();
    expect(consultas()).toEqual([
      { busqueda: undefined, pagina: 1, limite: 20 },
      { busqueda: undefined, pagina: 3, limite: 20 },
      { busqueda: 'Arg', pagina: 1, limite: 20 },
    ]);
    scope.stop();
  });

  it('informa el error y descarta respuestas reemplazadas', async () => {
    let responder!: (valor: unknown) => void;
    request.mockReset()
      .mockImplementationOnce(() => new Promise(resolve => { responder = resolve; }))
      .mockRejectedValueOnce(new Error('500'));
    const scope = effectScope();
    const paises = scope.run(() => usePaisesAdministracion())!;
    const primera = paises.cargar();
    await paises.cargar();
    responder({ datos: [{ id: 'viejo' }], total: 1 });
    await primera;
    expect(paises.paises.value).toEqual([]);
    expect(paises.error.value).toBe('No pudimos cargar los países. Intentá nuevamente.');
    expect(paises.cargando.value).toBe(false);
    scope.stop();
  });
});
