import { beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { flushPromises, mount } from '@vue/test-utils';
import CommandPalette from '../../app/shared/components/command/CommandPalette.vue';

interface Item { id: string; label: string; suffix?: string; kbds?: string[]; onSelect?: () => unknown }
interface Group { id: string; label: string; items: Item[] }

const route = { path: '/' };
const colorMode = { value: 'dark', preference: 'dark' };
const flightMap = { toggle3D: vi.fn(), resetNorth: vi.fn() };
const flightSelection = { setOrigin: vi.fn(), triggerFit: vi.fn(), clearSelection: vi.fn() };
const findAirportByCode = vi.fn();
const toast = { add: vi.fn() };
const globalMapOpen = ref(false);
const navigate = vi.fn().mockResolvedValue(true);
const shortcuts = vi.fn();

const Palette = defineComponent({
  name: 'UCommandPalette',
  props: { groups: Array, searchTerm: String },
  setup: () => () => h('div'),
});

function montar() {
  vi.stubGlobal('useRoute', () => route);
  vi.stubGlobal('useColorMode', () => colorMode);
  vi.stubGlobal('useFlightMap', () => flightMap);
  vi.stubGlobal('useFlightSelection', () => flightSelection);
  vi.stubGlobal('useCatalog', () => ({ findAirportByCode }));
  vi.stubGlobal('useToast', () => toast);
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
});

describe('paleta de comandos', () => {
  it('ofrece los grupos y accesos actuales', () => {
    const { groups } = montar();
    expect(groups().map(group => [group.id, group.items.map(entry => entry.id)])).toEqual([
      ['global-map', ['filter-global-map']],
      ['aeropuertos', ['eze', 'mad', 'mia', 'jfk', 'bog', 'gru', 'scl', 'cor', 'lim', 'gig'].map(code => `airport-${code}`)],
      ['map-actions', ['action-toggle-3d', 'action-reset-north', 'action-fit-route', 'action-clear-selection']],
      ['navigation', ['nav-explorar', 'nav-admin', 'nav-login', 'nav-home']],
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

  it('un aeropuerto se resuelve por código, se fija como origen y lleva al mapa', async () => {
    findAirportByCode.mockResolvedValue({ id: 'aeropuerto-eze' });
    const { item } = montar();
    abierta().value = true;
    await item('airport-eze').onSelect!();
    expect(abierta().value).toBe(false);
    expect(findAirportByCode).toHaveBeenCalledWith('EZE', expect.any(AbortSignal));
    expect(flightSelection.setOrigin).toHaveBeenCalledWith('aeropuerto-eze');
    expect(navigate).toHaveBeenCalledWith('/explorar');
  });

  it('avisa si el aeropuerto no existe y no navega', async () => {
    findAirportByCode.mockRejectedValue(new Error('404'));
    const { item } = montar();
    await item('airport-mad').onSelect!();
    expect(toast.add).toHaveBeenCalledWith({ title: 'No se pudo encontrar el aeropuerto', color: 'error' });
    expect(flightSelection.setOrigin).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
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
});
