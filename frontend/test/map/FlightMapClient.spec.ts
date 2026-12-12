import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ref, shallowRef } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import FlightMap from '../../app/features/map/components/FlightMap.client.vue';
import { MAP_STYLES } from '../../app/shared/utils/estiloMapa';

// Caracteriza cómo el componente traduce selección, filtros y tema en órdenes de cámara y capas.
const flyTo = vi.fn();
const resize = vi.fn();
const map = {
  initMap: vi.fn(), destroyMap: vi.fn(), updateLayers: vi.fn(), fitRoute: vi.fn(), fitHub: vi.fn(), fitGlobal: vi.fn(),
  setBaseMapStyle: vi.fn(), isLoaded: ref(false), falloInicio: ref(false), mapInstance: shallowRef<{ flyTo: typeof flyTo; resize: typeof resize } | null>(null),
};
const selection = {
  selectedOrigin: ref<string | null>(null), selectedDestination: ref<string | null>(null),
  selectedRouteData: ref<{ origen: { coordenadas: [number, number] }; destino: { coordenadas: [number, number] } } | null>(null),
  matchingRoutes: ref<unknown[]>([]), activeRouteId: ref<string | null>(null), mapFitTrigger: ref(0), clearHoveredEntity: vi.fn(),
};
const aeropuertos = ref<unknown[]>([]);
const globalMap = { visibleRoutes: ref<unknown[]>([]), fitTrigger: ref(0) };
const colorMode = ref('dark');
const camaraInicial = { center: [-30, 20], zoom: 2.5, pitch: 30, bearing: 0, duration: 1200 };

function montar() {
  vi.stubGlobal('useFlightMap', () => map);
  vi.stubGlobal('useFlightSelection', () => selection);
  vi.stubGlobal('useCatalog', () => ({ aeropuertos }));
  vi.stubGlobal('useGlobalMap', () => globalMap);
  vi.stubGlobal('useColorMode', () => colorMode);
  return mount(FlightMap, { attachTo: document.body, global: { stubs: { UIcon: true, UEmpty: { props: ['title'], template: '<div>{{ title }}</div>' } } } });
}

beforeEach(() => {
  vi.clearAllMocks();
  map.isLoaded.value = false;
  map.falloInicio.value = false;
  map.mapInstance.value = null;
  map.initMap.mockImplementation(() => { map.mapInstance.value = { flyTo, resize }; });
  selection.selectedOrigin.value = null;
  selection.selectedDestination.value = null;
  selection.selectedRouteData.value = null;
  globalMap.visibleRoutes.value = [];
  colorMode.value = 'dark';
});

describe('FlightMap.client', () => {
  it('inicia el mapa con la cámara aeronáutica y lo destruye al desmontar', async () => {
    const wrapper = montar();
    await flushPromises();
    expect(map.initMap).toHaveBeenCalledWith(expect.any(HTMLDivElement), { center: [-30, 20], zoom: 2.5, pitch: 30, bearing: 0 });
    expect(resize).toHaveBeenCalled();
    wrapper.unmount();
    expect(map.destroyMap).toHaveBeenCalledTimes(1);
  });

  it('muestra la carga hasta que el mapa está listo y entonces encuadra la vista global', async () => {
    const wrapper = montar();
    await flushPromises();
    const texto = wrapper.text();
    map.isLoaded.value = true;
    await flushPromises();
    expect(map.fitGlobal).toHaveBeenCalledTimes(1);
    expect(wrapper.text().length).toBeLessThan(texto.length);
    wrapper.unmount();
  });

  it('encuadra el hub con solo origen o destino y la ruta con ambos', async () => {
    const wrapper = montar();
    await flushPromises();
    selection.selectedOrigin.value = 'eze';
    await flushPromises();
    expect(map.fitHub).toHaveBeenLastCalledWith('eze');
    selection.selectedDestination.value = 'mad';
    await flushPromises();
    expect(map.fitRoute).toHaveBeenCalled();
    expect(map.updateLayers).toHaveBeenCalled();
    // Quitar el origen con destino vigente no mueve la cámara: solo se refrescan las capas.
    map.fitHub.mockClear();
    map.updateLayers.mockClear();
    selection.selectedOrigin.value = null;
    await flushPromises();
    expect(map.fitHub).not.toHaveBeenCalled();
    expect(map.updateLayers).toHaveBeenCalled();
    selection.selectedDestination.value = null;
    selection.selectedDestination.value = 'gru';
    await flushPromises();
    expect(map.fitHub).toHaveBeenLastCalledWith('gru');
    wrapper.unmount();
  });

  it('encuadra la ruta cuando llegan sus coordenadas', async () => {
    const wrapper = montar();
    await flushPromises();
    selection.selectedRouteData.value = { origen: { coordenadas: [-58, -34] }, destino: { coordenadas: [-3, 40] } };
    await flushPromises();
    expect(map.fitRoute).toHaveBeenCalledWith([-58, -34], [-3, 40]);
    wrapper.unmount();
  });

  it('al limpiar la selección vuelve a la vista global o a la cámara inicial', async () => {
    selection.selectedOrigin.value = 'eze';
    const wrapper = montar();
    await flushPromises();
    selection.selectedOrigin.value = null;
    await flushPromises();
    expect(flyTo).toHaveBeenCalledWith(camaraInicial);
    globalMap.visibleRoutes.value = [{}];
    selection.selectedOrigin.value = 'eze';
    await flushPromises();
    map.fitGlobal.mockClear();
    selection.selectedOrigin.value = null;
    await flushPromises();
    expect(map.fitGlobal).toHaveBeenCalled();
    wrapper.unmount();
  });

  it('reencuadra a pedido según la selección vigente', async () => {
    const wrapper = montar();
    await flushPromises();
    selection.mapFitTrigger.value++;
    await flushPromises();
    expect(flyTo).toHaveBeenCalledWith(camaraInicial);
    selection.selectedOrigin.value = 'eze';
    await flushPromises();
    map.fitHub.mockClear();
    selection.mapFitTrigger.value++;
    await flushPromises();
    expect(map.fitHub).toHaveBeenCalledWith('eze');
    globalMap.fitTrigger.value++;
    await flushPromises();
    expect(map.fitGlobal).toHaveBeenCalled();
    wrapper.unmount();
  });

  it('refresca capas al cambiar datos y cambia el estilo base con el tema', async () => {
    const wrapper = montar();
    await flushPromises();
    aeropuertos.value = [{}];
    await flushPromises();
    expect(selection.clearHoveredEntity).toHaveBeenCalled();
    expect(map.updateLayers).toHaveBeenCalled();
    colorMode.value = 'light';
    await flushPromises();
    expect(map.setBaseMapStyle).toHaveBeenLastCalledWith(MAP_STYLES.light);
    colorMode.value = 'dark';
    await flushPromises();
    expect(map.setBaseMapStyle).toHaveBeenLastCalledWith(MAP_STYLES.dark);
    wrapper.unmount();
  });
});

describe('mapa sin WebGL', () => {
  it('reemplaza el radar de carga por un aviso con reintento', async () => {
    map.initMap.mockImplementation(() => { map.falloInicio.value = true; });
    const wrapper = montar();
    await flushPromises();
    expect(wrapper.text()).toContain('No se pudo mostrar el mapa');
    expect(map.initMap).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });
});
