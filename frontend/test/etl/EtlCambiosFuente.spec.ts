import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import EtlCambiosFuente from '~/features/etl/components/EtlCambiosFuente.vue';

const cambiosDeFuente = vi.hoisted(() => vi.fn());
vi.mock('~/features/etl/composables/useEtlData', () => ({ useEtlData: () => ({ servicio: { cambiosDeFuente } }) }));

const montar = () => mount(EtlCambiosFuente, {
  props: { procesoId: 'p1', periodo: '2026-09', proveedor: 'BTS', modelValue: [] },
  global: { stubs: { UCheckbox: { props: ['label'], template: '<label>{{ label }}</label>' }, UButton: true } },
});

it('consulta solo al abrir y no muestra nada si no hay cambios', async () => {
  cambiosDeFuente.mockResolvedValue({ datos: [], total: 0 });
  const wrapper = montar();
  await flushPromises();
  expect(cambiosDeFuente).toHaveBeenCalledWith('p1', { periodo: '2026-09', pagina: 1, limite: 10 }, expect.any(AbortSignal));
  expect(wrapper.text()).toBe('');
});

it('avisa cuántos datos son de otra fuente y permite marcarlos', async () => {
  cambiosDeFuente.mockResolvedValue({
    total: 1,
    datos: [{
      origenId: 'a', destinoId: 'b', aerolineaId: 'c', fuentes: ['OAG'], ejecucion: null,
      origen: { iata: 'JFK', nombre: 'JFK' }, destino: { iata: 'MIA', nombre: 'Miami' }, aerolinea: { nombre: 'Delta' },
    }],
  });
  const wrapper = montar();
  await flushPromises();
  expect(wrapper.text()).toContain('ya tiene datos de otra fuente');
  expect(wrapper.text()).toContain('JFK → MIA · Delta · OAG → BTS');
});
