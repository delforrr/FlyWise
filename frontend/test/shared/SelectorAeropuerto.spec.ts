import { defineComponent, nextTick } from 'vue';
import { mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import SelectorAeropuerto from '~/shared/components/pickers/SelectorAeropuerto.vue';
import { mapAeropuerto } from '~/shared/utils/aeropuerto';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));

const menu = defineComponent({
  props: ['items', 'searchTerm', 'open', 'modelValue'],
  emits: ['update:searchTerm', 'update:modelValue', 'update:open'],
  template: '<div />',
});
const global = { components: { UInputMenu: menu }, stubs: { UIcon: true } };
const ezeiza = {
  id: 'eze', iata: 'EZE', icao: 'SAEZ', nombre: 'Ministro Pistarini', ciudad: 'Ezeiza', nombrePais: 'Argentina', latitud: -34.8, longitud: -58.5,
};

afterEach(() => { vi.useRealTimers(); request.mockReset(); });

it.each(['form', 'hero', 'drawer', 'hud'] as const)('busca con espera y desde dos caracteres en modo %s', async mode => {
  vi.useFakeTimers();
  request.mockResolvedValue([]);
  const wrapper = mount(SelectorAeropuerto, { props: { mode }, global });
  const input = wrapper.findComponent(menu);
  input.vm.$emit('update:open', true);
  expect(request).not.toHaveBeenCalled();
  input.vm.$emit('update:searchTerm', 'E');
  await nextTick();
  await vi.advanceTimersByTimeAsync(250);
  expect(request).not.toHaveBeenCalled();
  input.vm.$emit('update:searchTerm', 'EZ');
  await nextTick();
  await vi.advanceTimersByTimeAsync(200);
  input.vm.$emit('update:searchTerm', ' eze ');
  await nextTick();
  await vi.advanceTimersByTimeAsync(249);
  expect(request).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(request).toHaveBeenCalledExactlyOnceWith('/aeropuertos/buscar', {
    query: { q: 'eze', limit: 20 }, signal: expect.any(AbortSignal),
  });
  wrapper.unmount();
});

it('descarta respuestas tardías y avisa qué aeropuerto se eligió', async () => {
  vi.useFakeTimers();
  let resolverPrimera!: (value: unknown) => void;
  request.mockImplementationOnce(() => new Promise(resolve => { resolverPrimera = resolve; }));
  request.mockResolvedValueOnce([ezeiza]);
  const wrapper = mount(SelectorAeropuerto, { props: { mode: 'hero' }, global });
  const input = wrapper.findComponent(menu);
  input.vm.$emit('update:open', true);

  input.vm.$emit('update:searchTerm', 'Buenos Aires');
  await nextTick();
  await vi.advanceTimersByTimeAsync(250);
  input.vm.$emit('update:searchTerm', 'EZE');
  await nextTick();
  await vi.advanceTimersByTimeAsync(250);
  resolverPrimera([{ id: 'old', nombre: 'Anterior' }]);
  await nextTick();
  expect(request.mock.calls[0]?.[1].signal.aborted).toBe(true);
  expect(input.props('items')).toEqual([expect.objectContaining({ id: 'eze', label: 'Ministro Pistarini [EZE]' })]);

  input.vm.$emit('update:modelValue', { id: 'eze' });
  expect(wrapper.emitted('update:modelValue')).toEqual([['eze']]);
  expect(wrapper.emitted('elegido')).toEqual([[expect.objectContaining({ id: 'eze', iata: 'EZE' })]]);
  wrapper.unmount();
});

it('muestra la selección vigente desde los aeropuertos conocidos o la referencia del registro', () => {
  const hud = mount(SelectorAeropuerto, { props: { mode: 'hud', modelValue: 'eze', conocidos: [mapAeropuerto(ezeiza)] }, global });
  expect(hud.findComponent(menu).props('modelValue')).toEqual(expect.objectContaining({ id: 'eze', label: 'EZE — Ezeiza' }));

  const formulario = mount(SelectorAeropuerto, {
    props: { modelValue: 'eze', referencia: { id: 'eze', iata: 'EZE', nombre: 'Ministro Pistarini' } },
    global,
  });
  expect(formulario.findComponent(menu).props('modelValue')).toEqual(expect.objectContaining({ label: 'EZE · Ministro Pistarini' }));
});
