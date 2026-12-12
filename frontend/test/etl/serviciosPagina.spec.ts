import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/features/etl/services/monitoreoService', async (original) => ({
  ...(await original<object>()),
  conectarFlujoMonitoreo: vi.fn(() => new Promise<void>(() => {})),
}));
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));

// La página se importa al cargar el archivo y no dentro de la prueba: transformarla tarda
// varios segundos con la suite en paralelo y consumía el plazo de 5 s de la primera prueba.
const { default: Cargas } = await import('~/pages/admin/index.vue');

async function montar() {
  vi.stubGlobal('definePageMeta', vi.fn());
  vi.stubGlobal('useSeoMeta', vi.fn());
  vi.stubGlobal('useRoute', () => ({ query: {} }));
  vi.stubGlobal('useRouter', () => ({ replace: vi.fn() }));
  return mount(Cargas, { shallow: true, global: {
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
  expect(wrapper.find('etl-pipeline-list-stub').exists()).toBe(false);
  wrapper.unmount();
});

it('si la consulta falla muestra el error y no un listado vacío', async () => {
  request.mockRejectedValue(new Error('caída'));
  const wrapper = await montar();
  await flushPromises();
  expect(wrapper.get('[role="alert"]').text()).toContain('No se pudieron consultar las fuentes');
  expect(wrapper.find('etl-pipeline-list-stub').exists()).toBe(false);
  wrapper.unmount();
});
