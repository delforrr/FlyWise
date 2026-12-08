import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/features/etl/services/monitoreoService', async (original) => ({
  ...(await original<object>()),
  conectarFlujoMonitoreo: vi.fn(() => new Promise<void>(() => {})),
}));
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));

async function montar() {
  vi.stubGlobal('definePageMeta', vi.fn());
  vi.stubGlobal('useSeoMeta', vi.fn());
  const { default: Servicios } = await import('~/pages/admin/servicios.vue');
  return mount(Servicios, { shallow: true, global: {
    stubs: {
      UAlert: { props: ['title', 'description'], template: '<div role="alert">{{ title }} {{ description }}</div>' },
      UEmpty: { props: ['title'], template: '<p>{{ title }}</p>' },
    },
  } });
}

it('mientras consulta no dice «ninguna coincide con los filtros»', async () => {
  request.mockImplementation(() => new Promise(() => {}));
  const wrapper = await montar();
  await flushPromises();
  expect(wrapper.find('[aria-label="Cargando fuentes"]').exists()).toBe(true);
  expect(wrapper.text()).not.toContain('No se encontraron fuentes');
  wrapper.unmount();
});

it('si la consulta falla muestra el error y no un listado vacío', async () => {
  request.mockRejectedValue(new Error('caída'));
  const wrapper = await montar();
  await flushPromises();
  expect(wrapper.get('[role="alert"]').text()).toContain('No se pudieron consultar las fuentes');
  expect(wrapper.text()).not.toContain('No se encontraron fuentes');
  wrapper.unmount();
});
