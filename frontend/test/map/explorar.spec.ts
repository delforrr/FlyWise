import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, shallowMount } from '@vue/test-utils';
import { ref, nextTick } from 'vue';
import { ArcLayer } from '@deck.gl/layers';
import Explorar from '../../app/pages/explorar.vue';
import { useGlobalMap, type GlobalMapFilter } from '../../app/features/map/composables/useGlobalMap';
import { useFiltroPuntualidad } from '../../app/features/map/composables/useFiltroPuntualidad';
import { buildFlightMapLayers } from '../../app/features/map/utils/mapLayers';
import type { LecturaMapa, NivelOtp } from '../../app/shared/types/route';
import { lecturaFixture, rutaMapaFixture } from '../fixtures/lecturaMapa';
import { mapRutaMapa } from '../../app/shared/utils/rutaMapa';
import ResumenPuntualidadMapa from '../../app/features/map/components/ResumenPuntualidadMapa.vue';

vi.mock('~/features/map/composables/useShortcuts', () => ({ useShortcuts: vi.fn() }));

function setup(origen?: string, useMap?: typeof useGlobalMap) {
  const selectedOrigin = ref(origen);
  const selectedDestination = ref<string>();
  const globalMap = {
    isOpen: ref(false), filter: ref<GlobalMapFilter>({ mode: 'global', limit: 50 }),
    visibleRoutes: ref([]), loading: ref(false), error: ref(null), load: vi.fn(), reload: vi.fn(),
  };
  const clearSelection = () => { selectedOrigin.value = undefined; selectedDestination.value = undefined; };
  const loadRoutes = vi.fn();
  vi.stubGlobal('useSeoMeta', vi.fn());
  vi.stubGlobal('useCatalog', () => ({ aeropuertos: ref([]), rutas: ref([]), loadRoutes }));
  vi.stubGlobal('useFlightSelection', () => ({ selectedOrigin, selectedDestination, clearSelection }));
  vi.stubGlobal('useGlobalMap', useMap ?? (() => globalMap));
  const wrapper = shallowMount(Explorar, { global: { components: { ResumenPuntualidadMapa }, stubs: {
    ResumenPuntualidadMapa: false,
    GlobalMapFilters: { name: 'GlobalMapFilters', emits: ['apply'], template: '<div />' },
    UButton: { props: ['label'], template: '<button>{{ label }}</button>' },
    ClientOnly: true, AppHeader: true, RouteResults: true, MobileSearchDrawer: true,
    HudWrapper: true,
    UPopover: { template: '<div><slot /><slot name="content" /></div>' },
    UIcon: true, FlightMap: true, MapTooltip: true,
  } } });
  return { wrapper, selectedOrigin, selectedDestination, globalMap, clearSelection, loadRoutes };
}

describe('Global map entry', () => {
  beforeEach(() => vi.clearAllMocks());
  it('opens on a global entry and when returning from a selection', async () => {
    const state = setup();
    expect(state.globalMap.isOpen.value).toBe(true); expect(state.globalMap.load).toHaveBeenCalledTimes(1);
    state.globalMap.isOpen.value = false;
    state.selectedOrigin.value = 'airport-a'; await nextTick();
    expect(state.loadRoutes).toHaveBeenCalledWith('airport-a', undefined);
    state.clearSelection(); await nextTick();
    expect(state.globalMap.isOpen.value).toBe(true);
    expect(state.globalMap.load).toHaveBeenCalledTimes(2);
    state.wrapper.unmount();
  });
  it('preserves selection on entry and applying filters returns to global without reopening', async () => {
    const state = setup('airport-a');
    expect(state.globalMap.isOpen.value).toBe(false); expect(state.globalMap.load).not.toHaveBeenCalled();
    state.globalMap.isOpen.value = true;
    state.wrapper.findComponent({ name: 'GlobalMapFilters' }).vm.$emit('apply', { mode: 'global', limit: 20 });
    await nextTick();
    expect(state.selectedOrigin.value).toBeUndefined();
    expect(state.globalMap.filter.value.limit).toBe(20);
    expect(state.globalMap.isOpen.value).toBe(false);
    expect(state.globalMap.load).toHaveBeenCalledTimes(1);
    state.wrapper.unmount();
  });
  it('shows a readable error after a 502 and retries the same country filters', async () => {
    const filters: GlobalMapFilter = {
      mode: 'paises', limit: 50, paisOrigenId: 'pais-a', paisDestinoId: 'pais-b',
    };
    const fetch = vi.fn()
      .mockRejectedValueOnce(new Error('[GET] "/api/rutas/globales?mode=paises": 502 Bad Gateway'))
      .mockResolvedValueOnce(lecturaFixture([]));
    vi.stubGlobal('$fetch', fetch);
    const { wrapper } = setup('airport-a', useGlobalMap);
    wrapper.findComponent({ name: 'GlobalMapFilters' }).vm.$emit('apply', filters);
    await flushPromises();

    const alert = wrapper.get('[role="alert"]');
    expect(alert.text()).toBe('No se pudieron cargar las conexiones. Intentá de nuevo.');
    expect(alert.element.closest('.hud-panel')?.classList.contains('hidden')).toBe(false);
    await wrapper.findAll('button').find(button => button.text() === 'Reintentar')?.trigger('click');
    await flushPromises();

    expect(fetch).toHaveBeenCalledTimes(2);
    for (const call of fetch.mock.calls) {
      expect(call).toEqual(['/api/rutas/globales', expect.objectContaining({ query: filters })]);
    }
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    const vacio = wrapper.get('.hud-panel');
    expect(vacio.text()).toContain('No hay conexiones para estos filtros.');
    expect(vacio.classes()).not.toContain('hidden');
    wrapper.unmount();
  });

  it('reintentar con conexiones a la vista las conserva y relee sin reencuadrar', async () => {
    const state = setup();
    await flushPromises();
    state.globalMap.load.mockClear();
    state.globalMap.visibleRoutes.value = [mapRutaMapa(rutaMapaFixture('a', 'b', { otp15: 90, nivel: 'ALTA' }))] as never;
    state.globalMap.error.value = 'No se pudieron cargar las conexiones. Intentá de nuevo.' as never;
    await nextTick();
    await state.wrapper.findAll('button').find(button => button.text() === 'Reintentar')!.trigger('click');
    expect(state.globalMap.reload).toHaveBeenCalledTimes(1);
    expect(state.globalMap.load).not.toHaveBeenCalled();
    state.wrapper.unmount();
  });

  it.each([false, true])('relee la vista con el mes y la aerolínea y descarta lecturas atrasadas (falla: %s)', async (falla) => {
    const ruta = (otp15: number, nivel: NivelOtp) => rutaMapaFixture('a', 'b', { otp15, nivel });
    const anterior = Promise.withResolvers<LecturaMapa>();
    const aviso = vi.fn();
    vi.stubGlobal('useToast', () => ({ add: aviso }));
    const fetch = vi.fn((path: string, options?: { query?: { fecha?: string; aerolineaId?: string } }) => {
      if (path === '/api/metricas/mapa/opciones') return Promise.resolve({
        periodoInicial: '2026-08', periodos: ['2026-08', '2026-07'], publicados: ['2026-08'],
        aerolineas: [{ id: 'ar', nombre: 'Operador', iata: 'AR' }],
      });
      if (options?.query?.fecha === '2026-07-10') return anterior.promise;
      if (options?.query?.aerolineaId) return Promise.resolve(lecturaFixture([ruta(85, 'MEDIA')], '2026-08'));
      return Promise.resolve(lecturaFixture([ruta(0, 'BAJA')], '2026-08'));
    });
    vi.stubGlobal('$fetch', fetch);
    const { wrapper } = setup(undefined, useGlobalMap);
    try {
      await flushPromises();
      const mapa = useGlobalMap();
      const { filtro, periodoVigente, cargarOpciones } = useFiltroPuntualidad();
      await cargarOpciones();
      expect(filtro.value.fecha).toBe('');
      expect(periodoVigente.value).toBe('2026-08');
      expect(mapa.visibleRoutes.value[0]?.puntualidad.resultado.nivel).toBe('BAJA');
      filtro.value = { ...filtro.value, fecha: '2026-07-10' };
      await nextTick();
      filtro.value = { ...filtro.value, fecha: '2026-08-10' };
      await nextTick();
      filtro.value = { ...filtro.value, aerolineaId: 'ar' };
      await nextTick();
      if (falla) anterior.reject(new Error('502 Bad Gateway'));
      else anterior.resolve(lecturaFixture([ruta(45, 'BAJA')], '2026-07'));
      await flushPromises();
      const rutas = mapa.visibleRoutes.value;
      expect(rutas[0]?.puntualidad.resultado).toEqual({ otp15: 85, nivel: 'MEDIA', tasaCancelacion: null, demoraPromedioMin: null });
      const [arcos] = buildFlightMapLayers({ isLight: true, matchingRoutes: rutas });
      if (!(arcos instanceof ArcLayer) || typeof arcos.props.getSourceColor !== 'function')
        throw new Error('Falta el color del arco');
      expect(arcos.props.getSourceColor(rutas[0]!, { index: 0, data: rutas, target: [] }))
        .toEqual([245, 158, 11, 220]);
      expect(wrapper.find('[role="alert"]').exists()).toBe(false);
      expect(aviso).not.toHaveBeenCalled();
      expect(fetch).toHaveBeenCalledWith('/api/rutas/globales', expect.objectContaining({
        query: expect.objectContaining({ fecha: '2026-08-10', aerolineaId: 'ar' }),
      }));
      expect(fetch.mock.calls.some(([path]) => path === '/api/metricas/mapa')).toBe(false);
    } finally {
      wrapper.unmount();
    }
  });

  it('vuelve al último mes publicado y a todas las aerolíneas cuando desaparecen del filtro', async () => {
    const operador = { id: 'ar', nombre: 'Operador', iata: 'AR' };
    const opciones = vi.fn()
      .mockResolvedValueOnce({ periodoInicial: '2026-08', periodos: ['2026-08', '2026-09'], publicados: ['2026-08'], aerolineas: [operador] })
      .mockResolvedValueOnce({ periodoInicial: '2026-08', periodos: ['2026-08'], publicados: ['2026-08'], aerolineas: [] });
    vi.stubGlobal('$fetch', (path: string) => path.endsWith('/opciones') ? opciones() : Promise.resolve(lecturaFixture([])));
    const { wrapper } = setup(undefined, useGlobalMap);
    try {
      await flushPromises();
      const { filtro, cargarOpciones, actualizar } = useFiltroPuntualidad();
      await cargarOpciones();
      filtro.value = { fecha: '2026-09-10', aerolineaId: 'ar', riesgoMaximo: 100 };
      await actualizar();
      await flushPromises();
      expect(filtro.value).toEqual({ fecha: '2026-09-10', aerolineaId: '', riesgoMaximo: 100 });
    } finally {
      wrapper.unmount();
    }
  });
});
