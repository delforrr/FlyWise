import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import ConexionesConEscala from '../../app/features/map/components/results/ConexionesConEscala.vue';

enableAutoUnmount(afterEach);

const par = { origenId: 'a', destinoId: 'b', periodo: '2026-08', origenIata: 'EZE', destinoIata: 'MAD' };

function montar(fetch: ReturnType<typeof vi.fn>, props = par) {
  vi.stubGlobal('$fetch', fetch);
  return mount(ConexionesConEscala, { props, global: { stubs: { UIcon: true, UButton: { emits: ['click'], template: '<button @click="$emit(\'click\')"><slot /></button>' } } } });
}

it('lista las conexiones con su puntualidad combinada y la advertencia de aproximación', async () => {
  const fetch = vi.fn().mockResolvedValue({
    periodo: '2026-08',
    conexiones: [{
      escala: { id: 'x', iata: 'GRU', nombre: 'Guarulhos', ciudad: 'São Paulo', pais: 'Brasil' },
      distanciaKm: 10234.4,
      tramos: [{ otp15: 90, nivel: 'ALTA' }, { otp15: null, nivel: 'SIN_DATOS' }],
      otp15Combinado: null,
    }, {
      escala: { id: 'y', iata: 'LIS', nombre: 'Lisboa', ciudad: 'Lisboa', pais: 'Portugal' },
      distanciaKm: 10500,
      tramos: [{ otp15: 90, nivel: 'ALTA' }, { otp15: 80, nivel: 'MEDIA' }],
      otp15Combinado: 72,
    }],
  });
  const wrapper = montar(fetch);
  await flushPromises();

  expect(fetch).toHaveBeenCalledWith('/api/metricas/escalas', expect.objectContaining({
    query: { origenId: 'a', destinoId: 'b', periodo: '2026-08' },
  }));
  const texto = wrapper.text();
  expect(texto).toContain('EZE → GRU → MAD');
  expect(texto).toContain('Escala en São Paulo, Brasil');
  expect(texto).toContain('sin datos');
  expect(texto).toContain('≈72,0\u00a0%');
  expect(texto).toContain('no contempla el tiempo de conexión');
});

it('sin período no lo envía y avisa cuando no hay conexiones', async () => {
  const fetch = vi.fn().mockResolvedValue({ periodo: null, conexiones: [] });
  const wrapper = montar(fetch, { ...par, periodo: null as unknown as string });
  await flushPromises();
  expect(fetch.mock.calls[0]![1]).toMatchObject({ query: { origenId: 'a', destinoId: 'b' } });
  expect(wrapper.text()).toContain('No hay conexiones con una escala');
});

it('muestra el error sin romper el panel y permite reintentar', async () => {
  const fetch = vi.fn().mockRejectedValueOnce(new Error('caída')).mockResolvedValue({ periodo: null, conexiones: [] });
  const wrapper = montar(fetch);
  await flushPromises();
  expect(wrapper.get('[role="alert"]').text()).toContain('No se pudieron consultar');
  await wrapper.get('[role="alert"] button').trigger('click');
  await flushPromises();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(wrapper.text()).toContain('No hay conexiones con una escala');
});
