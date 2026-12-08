import { flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h } from 'vue';
import { olvidarIndicadores, useIndicadoresAeropuerto } from '../../app/shared/composables/useIndicadoresAeropuerto';

const request = vi.hoisted(() => vi.fn());
vi.mock('../../app/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));

const montar = () => mount(defineComponent({
  setup() { useIndicadoresAeropuerto(() => 'a1', { esperaMs: 250 }); return () => h('div'); },
}));

describe('useIndicadoresAeropuerto', () => {
  beforeEach(() => { vi.useFakeTimers(); olvidarIndicadores(); request.mockReset().mockResolvedValue({ puntualidad: null, actividad: null }); });
  afterEach(() => vi.useRealTimers());

  it('no pide si el cursor se va antes de la espera', async () => {
    montar().unmount();
    await vi.advanceTimersByTimeAsync(500);
    expect(request).not.toHaveBeenCalled();
  });

  it('pide tras la espera y reutiliza la respuesta', async () => {
    const primero = montar();
    await vi.advanceTimersByTimeAsync(250);
    await flushPromises();
    primero.unmount();
    montar();
    await vi.advanceTimersByTimeAsync(500);
    expect(request).toHaveBeenCalledTimes(1);
  });
});
