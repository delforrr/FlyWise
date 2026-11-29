import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref } from 'vue';
import { useListadoPaginado, type ConsultaPagina } from '../../app/shared/composables/useListadoPaginado';

const pagina = (datos: string[], total = datos.length) => ({ datos, total });

function crear(opciones: Partial<Parameters<typeof useListadoPaginado<string>>[0]> = {}) {
  const leer = vi.fn(async (_: ConsultaPagina) => pagina(['a'], 40));
  const scope = effectScope();
  const listado = scope.run(() => useListadoPaginado<string>({ leer, mensajeError: () => 'Falló', ...opciones }))!;
  return { leer, listado, scope };
}

afterEach(() => vi.useRealTimers());

describe('useListadoPaginado', () => {
  it('carga la página vigente y expone datos y total', async () => {
    const { leer, listado, scope } = crear();
    await listado.cargar();
    expect(leer).toHaveBeenCalledWith({ pagina: 1, busqueda: '', signal: expect.any(AbortSignal) });
    expect(listado.registros.value).toEqual(['a']);
    expect(listado.total.value).toBe(40);
    expect(listado.cargando.value).toBe(false);
    scope.stop();
  });

  it('muestra el mensaje de error y lo limpia en la lectura siguiente', async () => {
    const { leer, listado, scope } = crear();
    leer.mockRejectedValueOnce(new Error('[GET] /api/x 500'));
    await listado.cargar();
    expect(listado.error.value).toBe('Falló');
    await listado.cargar();
    expect(listado.error.value).toBe('');
    scope.stop();
  });

  it('descarta la respuesta de una lectura reemplazada', async () => {
    const { leer, listado, scope } = crear();
    let resolverPrimera!: (valor: { datos: string[]; total: number }) => void;
    leer.mockImplementationOnce(() => new Promise(resolve => { resolverPrimera = resolve; }));
    leer.mockResolvedValueOnce(pagina(['nueva']));
    const primera = listado.cargar();
    await listado.cargar();
    resolverPrimera(pagina(['vieja']));
    await primera;
    expect(listado.registros.value).toEqual(['nueva']);
    scope.stop();
  });

  it('en modo automático un filtro nuevo vuelve a la página 1 con una sola lectura', async () => {
    const tipo = ref('aeropuertos');
    const { leer, listado, scope } = crear({ filtros: () => tipo.value });
    listado.pagina.value = 3;
    await flushPromises();
    leer.mockClear();
    tipo.value = 'operadores';
    await nextTick();
    await flushPromises();
    expect(leer).toHaveBeenCalledOnce();
    expect(leer.mock.calls[0]![0].pagina).toBe(1);
    scope.stop();
  });

  it('espera a que se termine de escribir y busca con el término recortado', async () => {
    vi.useFakeTimers();
    const { leer, listado, scope } = crear({ esperaBusquedaMs: 250 });
    listado.busqueda.value = ' ez';
    await vi.advanceTimersByTimeAsync(100);
    listado.busqueda.value = ' eze ';
    await vi.advanceTimersByTimeAsync(249);
    expect(leer).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(leer).toHaveBeenCalledOnce();
    expect(leer.mock.calls[0]![0].busqueda).toBe('eze');
    scope.stop();
  });

  it('reiniciar desde otra página o desde la primera relee una sola vez', async () => {
    const { leer, listado, scope } = crear();
    listado.pagina.value = 2;
    await flushPromises();
    leer.mockClear();
    await listado.reiniciar();
    await flushPromises();
    expect(leer).toHaveBeenCalledOnce();
    leer.mockClear();
    await listado.reiniciar();
    expect(leer).toHaveBeenCalledOnce();
    scope.stop();
  });

  it('en modo manual solo lee al pedirlo', async () => {
    const tipo = ref('a');
    const { leer, listado, scope } = crear({ automatico: false, filtros: () => tipo.value });
    tipo.value = 'b';
    listado.pagina.value = 2;
    await flushPromises();
    expect(leer).not.toHaveBeenCalled();
    await listado.irAPagina(3);
    expect(leer).toHaveBeenCalledExactlyOnceWith({ pagina: 3, busqueda: '', signal: expect.any(AbortSignal) });
    scope.stop();
  });
});
