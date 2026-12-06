import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import type { Aeropuerto } from '../../app/shared/types/airport';
import CommandPalette from '../../app/shared/components/command/CommandPalette.vue';

interface Item { id: string; disabled?: boolean; loading?: boolean; label: string; suffix?: string; kbds?: string[]; onSelect?: () => unknown }
interface Group { id: string; label: string; ignoreFilter?: boolean; items: Item[] }

const route = { path: '/' };
const colorMode = { value: 'dark', preference: 'dark' };
const flightMap = { toggle3D: vi.fn(), resetNorth: vi.fn() };
const origenElegido = ref<string | undefined>(undefined);
const flightSelection = { triggerFit: vi.fn(), clearSelection: vi.fn(), setOrigin: vi.fn(), selectedOrigin: origenElegido };
const catalogo = { rememberAirport: vi.fn() };
const busqueda = { resultados: ref<Aeropuerto[]>([]), buscando: ref(false), fallo: ref(false) };
const globalMapOpen = ref(false);
const navigate = vi.fn().mockResolvedValue(true);
const shortcuts = vi.fn();

const Palette = defineComponent({
  name: 'UCommandPalette',
  props: { groups: Array, searchTerm: String },
  emits: ['update:searchTerm'],
  setup: () => () => h('div'),
});

function montar() {
  vi.stubGlobal('useRoute', () => route);
  vi.stubGlobal('useColorMode', () => colorMode);
  vi.stubGlobal('useFlightMap', () => flightMap);
  vi.stubGlobal('useFlightSelection', () => flightSelection);
  vi.stubGlobal('useCatalog', () => catalogo);
  vi.stubGlobal('useBusquedaAeropuertos', () => busqueda);
  vi.stubGlobal('useGlobalMap', () => ({ isOpen: globalMapOpen }));
  vi.stubGlobal('navigateTo', navigate);
  vi.stubGlobal('defineShortcuts', shortcuts);
  const wrapper = mount(CommandPalette, { global: { stubs: {
    UModal: { template: '<div><slot name="title"/><slot name="body"/></div>' },
    UCommandPalette: Palette, UIcon: true, UKbd: true,
  } } });
  const groups = () => wrapper.findComponent(Palette).props('groups') as Group[];
  const item = (id: string) => groups().flatMap(group => group.items).find(entry => entry.id === id)!;
  return { wrapper, groups, item };
}

const abierta = () => useState<boolean>('cockpit_command_palette_open', () => false);

beforeEach(() => {
  vi.clearAllMocks();
  route.path = '/';
  colorMode.value = 'dark';
  colorMode.preference = 'dark';
  globalMapOpen.value = false;
  origenElegido.value = undefined;
  busqueda.resultados.value = [];
  busqueda.buscando.value = false;
  busqueda.fallo.value = false;
});

const eze: Aeropuerto = {
  id: 'ap-eze', iata: 'EZE', codigoIata: 'EZE', icao: 'SAEZ', nombre: 'Ministro Pistarini',
  ciudad: 'Buenos Aires', pais: 'Argentina', coordenadas: { lat: -34.8, lon: -58.5 },
};

describe('paleta de comandos', () => {
  it('ofrece los grupos y accesos actuales', () => {
    const { groups } = montar();
    expect(groups().map(group => [group.id, group.items.map(entry => entry.id)])).toEqual([
      ['global-map', ['filter-global-map']],
      ['map-actions', ['action-toggle-3d', 'action-reset-north', 'action-fit-route', 'action-clear-selection']],
      ['navigation', ['nav-destinos', 'nav-explorar', 'nav-admin', 'nav-login', 'nav-home']],
      ['cabin', ['action-toggle-theme']],
      ['manual', ['action-shortcuts']],
    ]);
  });

  it('Cmd+K alterna la paleta', () => {
    montar();
    const [[definicion]] = shortcuts.mock.calls as [[{ meta_k: { usingInput: boolean; handler: () => void } }]];
    expect(definicion.meta_k.usingInput).toBe(true);
    definicion.meta_k.handler();
    expect(abierta().value).toBe(true);
    definicion.meta_k.handler();
    expect(abierta().value).toBe(false);
  });

  it('las acciones de mapa navegan a /explorar solo si hace falta', async () => {
    const { item } = montar();
    await item('action-toggle-3d').onSelect!();
    expect(navigate).toHaveBeenCalledWith('/explorar');
    expect(flightMap.toggle3D).toHaveBeenCalledTimes(1);
    route.path = '/explorar';
    navigate.mockClear();
    await item('action-reset-north').onSelect!();
    await item('action-fit-route').onSelect!();
    expect(flightMap.resetNorth).toHaveBeenCalledTimes(1);
    expect(flightSelection.triggerFit).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    route.path = '/';
    await item('action-clear-selection').onSelect!();
    expect(flightSelection.clearSelection).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('navega a secciones, abre filtros, atajos y cambia el tema', async () => {
    const { item } = montar();
    await item('nav-admin').onSelect!();
    expect(navigate).toHaveBeenLastCalledWith('/admin');
    route.path = '/admin';
    navigate.mockClear();
    await item('nav-admin').onSelect!();
    expect(navigate).not.toHaveBeenCalled();
    await item('filter-global-map').onSelect!();
    expect(navigate).toHaveBeenLastCalledWith('/explorar');
    expect(globalMapOpen.value).toBe(true);
    await item('action-shortcuts').onSelect!();
    expect(useState('cockpit_shortcuts_modal', () => false).value).toBe(true);
    item('action-toggle-theme').onSelect!();
    expect(colorMode.preference).toBe('light');
    await flushPromises();
  });

  it('titula el modal como paleta de comandos', () => {
    const { wrapper } = montar();
    expect(wrapper.text()).toContain('Paleta de comandos');
    expect(wrapper.text()).not.toContain('Atajos de Teclado');
  });

  describe('búsqueda de aeropuertos', () => {
    const buscar = async (wrapper: ReturnType<typeof montar>['wrapper'], texto: string) => {
      wrapper.findComponent(Palette).vm.$emit('update:searchTerm', texto);
      await flushPromises();
    };
    const grupo = (groups: () => Group[]) => groups().find(g => g.id === 'airports');

    it('no muestra el grupo con menos de dos caracteres', async () => {
      const { wrapper, groups } = montar();
      await buscar(wrapper, 'E');
      expect(grupo(groups)).toBeUndefined();
    });

    it('lista los aeropuertos encontrados sin refiltrarlos', async () => {
      busqueda.resultados.value = [eze];
      const { wrapper, groups } = montar();
      await buscar(wrapper, 'EZE');
      expect(grupo(groups)).toMatchObject({ ignoreFilter: true, items: [{ id: 'airport-ap-eze', suffix: 'SAEZ' }] });
      expect(grupo(groups)!.items[0]!.label).toContain('EZE');
    });

    it('indica carga, vacío y error', async () => {
      busqueda.buscando.value = true;
      const { wrapper, groups } = montar();
      await buscar(wrapper, 'EZ');
      expect(grupo(groups)!.items).toMatchObject([{ id: 'airports-loading', disabled: true, loading: true }]);
      busqueda.buscando.value = false;
      await flushPromises();
      expect(grupo(groups)!.items).toMatchObject([{ id: 'airports-empty', disabled: true }]);
      busqueda.fallo.value = true;
      await flushPromises();
      expect(grupo(groups)!.items).toMatchObject([{ id: 'airports-error', disabled: true }]);
    });

    it('elegir un aeropuerto lo fija como origen y navega a /explorar', async () => {
      busqueda.resultados.value = [eze];
      const { wrapper, item } = montar();
      await buscar(wrapper, 'EZE');
      await item('airport-ap-eze').onSelect!();
      expect(catalogo.rememberAirport).toHaveBeenCalledWith(eze);
      expect(flightSelection.setOrigin).toHaveBeenCalledWith(eze);
      expect(navigate).toHaveBeenCalledWith('/explorar');
    });

    it('ofrece explorar el destino de cada aeropuerto con código IATA', async () => {
      busqueda.resultados.value = [eze, { ...eze, id: 'ap-sin', codigoIata: null }];
      const { wrapper, groups, item } = montar();
      await buscar(wrapper, 'EZE');
      expect(groups().find(g => g.id === 'destinations')).toMatchObject({
        ignoreFilter: true,
        items: [{ id: 'destino-ap-eze', label: 'Explorar destino · Buenos Aires', suffix: 'EZE' }],
      });
      await item('destino-ap-eze').onSelect!();
      expect(navigate).toHaveBeenCalledWith('/destinos/EZE');
    });

    it('no alterna el origen si el aeropuerto ya era el origen', async () => {
      busqueda.resultados.value = [eze];
      origenElegido.value = 'ap-eze';
      const { wrapper, item } = montar();
      await buscar(wrapper, 'EZE');
      await item('airport-ap-eze').onSelect!();
      expect(flightSelection.setOrigin).not.toHaveBeenCalled();
      expect(navigate).toHaveBeenCalledWith('/explorar');
    });
  });
});
