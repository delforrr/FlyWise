import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));
const { useReferenciasCatalogo } = await import('../../app/features/catalogos/composables/useReferenciasCatalogo');

const aeropuerto = { id: 'a1', iata: 'EZE', nombre: 'Ezeiza' };

function montar(recursoInicial: 'aeropuertos' | 'aerolineas' = 'aeropuertos') {
  const recurso = ref<'aeropuertos' | 'aerolineas'>(recursoInicial);
  const busqueda = ref('');
  const scope = effectScope();
  const estado = scope.run(() => {
    const referencias = useReferenciasCatalogo();
    referencias.vigilar(() => recurso.value, () => busqueda.value);
    return referencias;
  })!;
  return { recurso, busqueda, estado, scope };
}

beforeEach(() => {
  vi.useFakeTimers();
  request.mockReset().mockResolvedValue({ datos: [aeropuerto], total: 1 });
});
afterEach(() => vi.useRealTimers());

describe('useReferenciasCatalogo', () => {
  it('carga el recurso al iniciar, sin esperar', async () => {
    const { estado, scope } = montar();
    expect(estado.cargando.value).toBe(true);
    await vi.waitFor(() => expect(estado.opciones.value).toEqual([aeropuerto]));
    expect(request).toHaveBeenCalledWith('/administracion/aeropuertos', expect.objectContaining({ query: expect.objectContaining({ busqueda: '' }) }));
    expect(estado.cargando.value).toBe(false);
    scope.stop();
  });

  it('espera a que se deje de escribir y cancela la búsqueda anterior', async () => {
    const { busqueda, scope } = montar();
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    busqueda.value = 'ez';
    await nextTick();
    busqueda.value = 'eze';
    await nextTick();
    vi.advanceTimersByTime(249);
    expect(request).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[1]![1].query.busqueda).toBe('eze');
    scope.stop();
  });

  it('deja un mensaje si la carga falla', async () => {
    request.mockRejectedValueOnce(new Error('caído'));
    const { estado, scope } = montar('aerolineas');
    await vi.waitFor(() => expect(estado.error.value).toBe('No pudimos cargar las opciones.'));
    expect(estado.cargando.value).toBe(false);
    scope.stop();
  });
});
