import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, expect, it, vi } from 'vitest';
import CargasFuente from '~/features/etl/components/CargasFuente.vue';
import DetalleFuente from '~/features/etl/components/DetalleFuente.vue';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/features/etl/services/monitoreoService', async (original) => ({
  ...(await original<object>()),
  conectarFlujoMonitoreo: vi.fn(() => new Promise<void>(() => {})),
}));
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));

const stubs = {
  AccionesFuente: true, ModalesFuente: true, CargasFuente: true, ConfiguracionFuente: true, EtlEstadoBadge: true, USkeleton: true,
  UEmpty: { props: ['title'], template: '<p>{{ title }}</p>' },
};
const navigateTo = vi.fn();
beforeEach(() => {
  navigateTo.mockReset();
  vi.stubGlobal('navigateTo', navigateTo);
  vi.stubGlobal('useSeoMeta', vi.fn());
  request.mockImplementation(async (path: string) => path === '/etl/procesos'
    ? [
        { id: '00000000-0000-4000-8000-000000000011', slug: 'ourairports-aeropuertos', nombre: 'OurAirports: aeropuertos', descripcion: '', pausado: false, entidadDestino: 'aeropuertos' },
        { id: '00000000-0000-4000-8000-000000000020', slug: 'oag', nombre: 'OAG Flight Info v2', descripcion: '', pausado: true, entidadDestino: 'otp_metrics', operacion: { proveedor: 'OAG' } },
      ]
    : []);
});

it('muestra la fuente por su slug y pasa a sus pestañas el enlace a los datos', async () => {
  const detalle = mount(DetalleFuente, { props: { slug: 'ourairports-aeropuertos' }, global: { stubs } });
  await flushPromises();
  expect(detalle.get('h1').text()).toBe('OurAirports: aeropuertos');
  const pestanas = detalle.getComponent(CargasFuente);
  expect(pestanas.props('datos')).toEqual({ to: '/admin/aeropuertos', etiqueta: 'Ver aeropuertos cargados' });
  expect(navigateTo).not.toHaveBeenCalled();
  detalle.unmount();
});

it('lleva la URL vieja con el id a la del slug, y un servicio de OAG a la página del proveedor', async () => {
  const vieja = mount(DetalleFuente, { props: { slug: '00000000-0000-4000-8000-000000000011' }, global: { stubs } });
  await flushPromises();
  expect(navigateTo).toHaveBeenCalledWith('/admin/fuentes/ourairports-aeropuertos', { replace: true });
  vieja.unmount();

  const oag = mount(DetalleFuente, { props: { slug: '00000000-0000-4000-8000-000000000020' }, global: { stubs } });
  await flushPromises();
  expect(navigateTo).toHaveBeenLastCalledWith('/admin/fuentes/oag', { replace: true });
  oag.unmount();
});

it('avisa cuando la fuente no existe', async () => {
  const ajena = mount(DetalleFuente, { props: { slug: 'otra' }, global: { stubs } });
  await flushPromises();
  expect(ajena.text()).toContain('Esta fuente no existe');
  ajena.unmount();
});
