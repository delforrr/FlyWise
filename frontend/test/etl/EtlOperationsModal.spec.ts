import { flushPromises, mount } from '@vue/test-utils';
import { expect, it, vi } from 'vitest';
import EtlOperationsModal from '~/features/etl/components/EtlOperationsModal.vue';
import type { ProcesoEtl } from '~/features/etl/types/etl';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));

const aeropuerto = (id: string, iata: string) => ({
  id, iata, icao: null, nombre: `Aeropuerto ${iata}`, ciudad: iata, nombrePais: 'Argentina', latitud: 0, longitud: 0,
});

it('muestra la etiqueta de los extremos ya configurados de cada tramo OAG', async () => {
  request.mockImplementation(async (path: string) => {
    if (path === '/administracion/aeropuertos/eze') return aeropuerto('eze', 'EZE');
    if (path === '/administracion/aeropuertos/cor') return aeropuerto('cor', 'COR');
    throw new Error(`inesperado: ${path}`);
  });
  const servicio = {
    id: 'p1', nombre: 'OAG', pausado: true, esSistema: false,
    operacion: { proveedor: 'OAG', periodo: '2026-10', tramos: [{ origenId: 'eze', destinoId: 'cor' }] },
  } as unknown as ProcesoEtl;
  const wrapper = mount(EtlOperationsModal, {
    props: { servicio },
    global: {
      stubs: {
        UModal: { template: '<div><slot name="body" /></div>' },
        UFormField: { template: '<div><slot /></div>' },
        UInput: true, USelect: true, USwitch: true, UButton: true, EtlScheduleFields: true,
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
