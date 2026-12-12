import { afterEach, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { useGlobalMap } from '../../app/features/map/composables/useGlobalMap';
import RouteCounterBadge from '../../app/features/map/components/indicators/RouteCounterBadge.vue';
import RouteHeader from '../../app/features/map/components/results/RouteHeader.vue';
import RouteResults from '../../app/features/map/components/results/RouteResults.vue';
import FromToDate from '../../app/features/map/components/search/FromToDate.vue';
import MobileSearchDrawer from '../../app/features/map/components/search/MobileSearchDrawer.vue';
import { useFlightSelection } from '../../app/features/map/composables/useFlightSelection';
import Explorar from '../../app/pages/explorar.vue';
import { useCatalog } from '../../app/features/map/composables/useCatalog';
import type { ExtremoRutaApi } from '../../app/shared/types/airport';
import type { LecturaMapa } from '../../app/shared/types/route';
import { lecturaFixture, rutaMapaFixture } from '../fixtures/lecturaMapa';

const eze: ExtremoRutaApi = {
  id: 'uuid-eze', iata: 'EZE', icao: null, nombre: 'Ministro Pistarini',
  ciudad: 'Buenos Aires', pais: 'Argentina', coordenadas: [-58, -34],
};
const jfk: ExtremoRutaApi = {
  id: 'uuid-jfk', iata: 'JFK', icao: null, nombre: 'John F. Kennedy',
  ciudad: 'Nueva York', pais: 'Estados Unidos', coordenadas: [-73, 40],
};
const ida = lecturaFixture([rutaMapaFixture(eze, jfk, { aerolineas: [{ iata: 'AA', nombre: 'American Airlines' }] })]);
const vacia = lecturaFixture([]);

function mountExplorer(fetchRoutes: () => Promise<LecturaMapa>) {
  vi.stubGlobal('useSeoMeta', vi.fn());
  vi.stubGlobal('useCatalog', useCatalog);
  vi.stubGlobal('useFlightSelection', useFlightSelection);
  vi.stubGlobal('useGlobalMap', useGlobalMap);
  vi.stubGlobal('$fetch', vi.fn((url: string) =>
    url === '/api/rutas/explorar' ? fetchRoutes() : Promise.resolve(vacia),
  ));

  const selection = useFlightSelection();
  selection.setRoute(eze.id, jfk.id);
  const wrapper = mount(Explorar, {
    global: {
      stubs: {
        RouteResults, RouteHeader, RouteCounterBadge, MobileSearchDrawer,
        UCard: { template: '<div><slot name="header" /><slot /></div>' },
        UEmpty: { props: ['title'], template: '<p>{{ title }}</p>' },
        AppHeader: { components: { FromToDate }, template: '<FromToDate />' },
        HudContainer: { template: '<div><slot /></div>' },
        UDrawer: { template: '<div><slot name="footer" /></div>' },
        UBadge: { template: '<span><slot /></span>' },
        GlobalMapFilters: true, HudWrapper: true, SelectorAeropuerto: true,
        USeparator: true, UPopover: true, UCalendar: true,
        ClientOnly: true, FlightMap: true, MapTooltip: true, UIcon: true, RouteDirectCard: true,
        UButton: { props: ['to', 'label'], emits: ['click'], template: '<a :data-to="to && JSON.stringify(to)" @click="$emit(\'click\')">{{ label }}<slot /></a>' },
        RouteHubConnections: true, ConexionesConEscala: true,
      },
    },
  });
  return { wrapper, selection };
}

enableAutoUnmount(afterEach);

it('muestra carga mientras EZE → JFK está pendiente y luego muestra la ida', async () => {
  const response = Promise.withResolvers<LecturaMapa>();
  const { wrapper } = mountExplorer(() => response.promise);

  await flushPromises();
  expect(wrapper.text()).not.toContain('Sin rutas disponibles');
  expect(wrapper.get('[role="status"]').text()).toBe('Cargando rutas…');
  expect(wrapper.text()).not.toMatch(/0\s*rutas/);

  response.resolve(ida);
  await flushPromises();
  expect(wrapper.text()).toContain('Ida · EZE → JFK');
  expect(wrapper.text()).not.toContain('Cargando rutas');
});

it('abre el par dirigido al seleccionar una conexión del hub', async () => {
  const { wrapper, selection } = mountExplorer(() => Promise.resolve(ida));
  selection.setRoute(eze.id);
  await flushPromises();

  wrapper.getComponent({ name: 'RouteHubConnections' }).vm.$emit('selectDestination', jfk.id);
  await flushPromises();

  expect(wrapper.text()).toContain('Ida · EZE → JFK');
});

it('mantiene la búsqueda más reciente pendiente y solo muestra vacío al completarla', async () => {
  const first = Promise.withResolvers<LecturaMapa>();
  const latest = Promise.withResolvers<LecturaMapa>();
  const fetchRoutes = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(latest.promise);
  const { wrapper, selection } = mountExplorer(fetchRoutes);

  selection.setRoute(eze.id, 'uuid-mad');
  await flushPromises();
  first.resolve(ida);
  await flushPromises();
  expect(wrapper.get('[role="status"]').text()).toBe('Cargando rutas…');

  latest.resolve(vacia);
  await flushPromises();
  expect(wrapper.text()).toContain('Sin rutas disponibles');
  expect(wrapper.text()).not.toContain('Cargando rutas');
  // Sin directo se ofrecen las alternativas con una escala.
  expect(wrapper.find('conexiones-con-escala-stub').exists()).toBe(true);
});

it('muestra un error en lugar de un resultado vacío cuando falla la búsqueda, y permite reintentar', async () => {
  let falla = true;
  const { wrapper } = mountExplorer(() => (falla ? Promise.reject(new Error('Service unavailable')) : Promise.resolve(ida)));

  await flushPromises();
  const alerta = wrapper.get('[role="alert"]');
  expect(alerta.text()).toContain('No se pudieron consultar las rutas.');
  expect(wrapper.text()).not.toContain('Sin rutas disponibles');

  falla = false;
  await alerta.get('a').trigger('click');
  await flushPromises();
  expect(wrapper.find('[role="alert"]').exists()).toBe(false);
});

it('solo anuncia conteos de rutas cuando hay una respuesta válida', async () => {
  const response = Promise.withResolvers<LecturaMapa>();
  const { wrapper } = mountExplorer(() => response.promise);

  await flushPromises();
  expect(wrapper.find('[aria-label="0 rutas disponibles"]').exists()).toBe(false);

  response.resolve(vacia);
  await flushPromises();
  expect(wrapper.findAll('[aria-label="0 rutas disponibles"]')).toHaveLength(1);
});

it('el par seleccionado ofrece explorar la ciudad destino destacando el origen', async () => {
  const { wrapper } = mountExplorer(() => Promise.resolve(ida));
  await flushPromises();
  const boton = wrapper.findAll('a').find(a => a.text().startsWith('Explorar destino'));
  expect(boton?.text()).toBe('Explorar destino · Nueva York');
  expect(JSON.parse(boton!.attributes('data-to')!)).toEqual({ path: '/destinos/JFK', query: { origen: 'EZE' } });
});
