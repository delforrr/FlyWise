import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { useCargasFuente } from '../../app/shared/composables/useCargasFuente';
import { presentarCarga } from '../../app/shared/utils/presentacionCarga';
import { carga, estadoFuente } from '../fixtures/fuente';

function montar(adaptador: Parameters<typeof useCargasFuente>[0], alPublicar = vi.fn()) {
  let api!: ReturnType<typeof useCargasFuente>;
  const wrapper = mount(defineComponent({ setup() { api = useCargasFuente(adaptador, 'ANAC', alPublicar); return () => h('div'); } }));
  return { api, wrapper, alPublicar };
}

describe('useCargasFuente', () => {
  const add = vi.fn();
  beforeEach(() => { vi.useFakeTimers(); add.mockReset(); vi.stubGlobal('useToast', () => ({ add })); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('sigue la carga pedida hasta que termina y avisa una sola vez', async () => {
    let filas = [carga({ estado: 'running' })];
    const adaptador = {
      estado: vi.fn(async () => estadoFuente()), ejecuciones: vi.fn(async () => filas),
      ejecutar: vi.fn(async () => ({})), reintentar: vi.fn(async () => ({})),
    };
    const { api, wrapper, alPublicar } = montar(adaptador);
    await api.ejecutar('2026-08');
    await flushPromises();
    expect(adaptador.ejecutar).toHaveBeenCalledWith('2026-08');
    expect(add).toHaveBeenCalledWith(expect.objectContaining({ color: 'success' }));
    expect(api.enCurso.value).toBe(true);
    expect(alPublicar).not.toHaveBeenCalled();
    filas = [carga()];
    await vi.advanceTimersByTimeAsync(3000);
    expect(alPublicar).toHaveBeenCalledTimes(1);
    const lecturas = adaptador.ejecuciones.mock.calls.length;
    await vi.advanceTimersByTimeAsync(9000);
    expect(adaptador.ejecuciones.mock.calls.length).toBe(lecturas);
    wrapper.unmount();
  });

  it('muestra el rechazo del backend sin encolar nada', async () => {
    const adaptador = {
      estado: vi.fn(async () => estadoFuente()), ejecuciones: vi.fn(async () => []),
      ejecutar: vi.fn(async () => { throw { data: { message: 'OAG pausado' } }; }), reintentar: vi.fn(),
    };
    const { api, wrapper } = montar(adaptador);
    await api.ejecutar();
    expect(api.error.value).toBe('OAG pausado');
    expect(add).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it('distingue un período no publicado de un fallo', () => {
    expect(presentarCarga(carga({ estado: 'failed', causa: 'NO_PUBLICADO' }))).toMatchObject({ etiqueta: 'No publicado', color: 'warning' });
    expect(presentarCarga(carga({ estado: 'failed', causa: 'DESCARTES' }))).toMatchObject({ etiqueta: 'Falló', color: 'error' });
  });

  it('una carga en curso que espera la cuota se presenta en pausa, con la fecha en que sigue', () => {
    expect(presentarCarga(carga({ estado: 'running' }), '2026-12-13T21:00:00Z')).toMatchObject({ titulo: 'Carga en espera de cuota', color: 'warning' });
    expect(presentarCarga(carga({ estado: 'running' }), null)).toMatchObject({ titulo: 'Carga en curso', color: 'info' });
    // Una carga terminada no está esperando nada, aunque la cuota siga cerrada.
    expect(presentarCarga(carga({ estado: 'completed' }), '2026-12-13T21:00:00Z')).toMatchObject({ color: 'success' });
  });
});
