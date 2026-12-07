import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import ParametrosOag from '~/features/etl/components/proveedores/ParametrosOag.vue';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));

const aeropuerto = (id: string, iata: string) => ({
  id, iata, icao: null, nombre: `Aeropuerto ${iata}`, ciudad: iata, nombrePais: 'Argentina', latitud: 0, longitud: 0,
});

it('muestra la etiqueta de los extremos ya configurados de cada tramo', async () => {
  request.mockImplementation(async (path: string) => {
    if (path === '/administracion/aeropuertos/eze') return aeropuerto('eze', 'EZE');
    if (path === '/administracion/aeropuertos/cor') return aeropuerto('cor', 'COR');
    throw new Error(`inesperado: ${path}`);
  });
  const wrapper = mount(ParametrosOag, {
    props: { modelValue: { periodo: '2026-10', tramos: [{ id: 0, origenId: 'eze', destinoId: 'cor' }] }, errores: {} },
    global: {
      stubs: {
        UInput: true, UButton: true,
        SelectorAeropuerto: {
          props: ['modelValue', 'conocidos'],
          template: '<output>{{ conocidos.find((a) => a.id === modelValue)?.iata }}</output>',
        },
      },
    },
  });
  await flushPromises();
  expect(wrapper.findAll('output').map((o) => o.text())).toEqual(['EZE', 'COR']);
});
