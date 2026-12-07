import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, expect, it, vi } from 'vitest';
import EtlOperationsModal from '~/features/etl/components/EtlOperationsModal.vue';
import type { ProcesoEtl } from '~/features/etl/types/etl';
import type { ValorServicio } from '~/features/etl/types/configuracionServicio';

const guardarServicio = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock('~/features/etl/composables/useServicioOperaciones', () => ({
  useServicioOperaciones: () => ({ guardar: guardarServicio, refresh }),
}));

/** El modal genérico se prueba aparte: acá se comprueba cómo lo alimenta y cómo persiste el adaptador. */
const ModalGenerico = {
  props: ['proveedores', 'servicio', 'fijarProveedor', 'guardar'],
  template: '<div />',
};
const montar = (servicio: ProcesoEtl | null) => mount(EtlOperationsModal, {
  props: { servicio },
  global: { stubs: { ConfiguracionServicioModal: ModalGenerico } },
});

beforeEach(() => {
  guardarServicio.mockReset().mockResolvedValue(undefined);
  refresh.mockReset().mockResolvedValue(undefined);
});

it('ofrece OAG y BTS y arranca sin valor inicial al crear', () => {
  const modal = montar(null).getComponent(ModalGenerico);
  expect(modal.props('proveedores').map((p: { id: string }) => p.id)).toEqual(['OAG', 'BTS']);
  expect(modal.props('servicio')).toBeNull();
});

it('traduce un servicio OAG existente a los valores del asistente, con cada tramo identificado', () => {
  const servicio = {
    id: 'p1', nombre: 'OAG', pausado: false, esSistema: true,
    operacion: { proveedor: 'OAG', periodo: '2026-10', tramos: [{ origenId: 'eze', destinoId: 'cor' }, { origenId: 'cor', destinoId: 'eze' }] },
    configuracionProgramacion: { expresionCron: '0 4 1 * *', zonaHoraria: 'UTC' },
  } as unknown as ProcesoEtl;
  const modal = montar(servicio).getComponent(ModalGenerico);
  expect(modal.props('servicio')).toEqual({
    proveedor: 'OAG', nombre: 'OAG', pausado: false, expresionCron: '0 4 1 * *', zonaHoraria: 'UTC',
    parametros: { periodo: '2026-10', tramos: [{ id: 0, origenId: 'eze', destinoId: 'cor' }, { id: 1, origenId: 'cor', destinoId: 'eze' }] },
  });
  expect(modal.props('fijarProveedor')).toBe(true);
});

it('al guardar envía los tramos sin identificadores internos y refresca la lista', async () => {
  const wrapper = montar({ id: 'p1', nombre: 'OAG', pausado: true } as unknown as ProcesoEtl);
  const valor: ValorServicio = {
    proveedor: 'OAG', nombre: 'OAG nuevo', pausado: true, expresionCron: '', zonaHoraria: 'UTC',
    parametros: { periodo: '2026-10', tramos: [{ id: 3, origenId: 'eze', destinoId: 'cor' }] },
  };
  await wrapper.getComponent(ModalGenerico).props('guardar')(valor);
  await flushPromises();
  expect(guardarServicio).toHaveBeenCalledWith({
    nombre: 'OAG nuevo', pausado: true, proveedor: 'OAG', periodo: '2026-10', expresionCron: '', zonaHoraria: 'UTC',
    tramos: [{ origenId: 'eze', destinoId: 'cor' }],
  }, 'p1');
  expect(refresh).toHaveBeenCalled();
});

it('un servicio BTS no envía tramos', async () => {
  const wrapper = montar(null);
  await wrapper.getComponent(ModalGenerico).props('guardar')({
    proveedor: 'BTS', nombre: 'BTS', pausado: true, expresionCron: '', zonaHoraria: 'UTC', parametros: { periodo: '2026-09' },
  });
  expect(guardarServicio).toHaveBeenCalledWith(expect.not.objectContaining({ tramos: expect.anything() }), undefined);
});
