import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import FichaProceso from '~/features/etl/components/FichaProceso.vue';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/features/etl/services/monitoreoService', async (original) => ({
  ...(await original<object>()),
  conectarFlujoMonitoreo: vi.fn(() => new Promise<void>(() => {})),
}));
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));

const stubs = { AccionesFuente: true, ModalesFuente: true, HistorialServicio: true, EtlEstadoBadge: true, USkeleton: true, UTabs: true, UProgress: true, UEmpty: { props: ['title'], template: '<p>{{ title }}</p>' } };

it('muestra la fuente pedida y avisa cuando no existe', async () => {
  request.mockImplementation(async (path: string) => path === '/etl/procesos'
    ? [{ id: 'p1', nombre: 'Países OurAirports', descripcion: '', pausado: false, entidadDestino: 'paises' }]
    : []);
  const ficha = mount(FichaProceso, { props: { id: 'p1' }, global: { stubs } });
  await flushPromises();
  expect(ficha.get('h1').text()).toBe('Países OurAirports');
  expect(ficha.text()).toContain('Nunca se cargó');
  ficha.unmount();

  const ajena = mount(FichaProceso, { props: { id: 'otra' }, global: { stubs } });
  await flushPromises();
  expect(ajena.text()).toContain('Esta fuente no existe');
  ajena.unmount();
});
