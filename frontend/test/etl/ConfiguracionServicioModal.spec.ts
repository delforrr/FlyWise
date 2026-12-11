import { UStepper, URadioGroup } from '../shared/stubsNuxtUi';
import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import ConfiguracionServicioModal from '~/shared/components/servicio/ConfiguracionServicioModal.vue';
import type { ValorServicio } from '~/shared/types/configuracionServicio';
import { BTS, OAG } from '~/features/etl/utils/proveedoresServicio';
import { ANAC, EUROCONTROL } from '~/shared/utils/proveedoresIndicadores';

vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => vi.fn().mockResolvedValue([]) }));

const stubs = {
  UStepper,
  URadioGroup,
  UModal: { template: '<div><slot name="body" /><slot name="footer" /></div>' },
  UInput: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />',
  },
  UButton: { emits: ['click'], template: '<button @click="$emit(\'click\')"><slot /></button>' },
  USwitch: { props: ['label'], template: '<span>{{ label }}</span>' },
  EtlScheduleFields: { props: ['cron', 'zona', 'permitidas'], template: '<p data-cron>{{ cron }}|{{ zona }}</p>' },
  ParametrosOag: true,
};

const existente: ValorServicio = {
  proveedor: 'ANAC', nombre: 'ANAC mensual', parametros: { fichaUrl: 'https://anac.test/ficha' },
  expresionCron: '0 4 1 * *', zonaHoraria: 'America/Argentina/Buenos_Aires', pausado: false,
};

function montar(props: Record<string, unknown>) {
  return mount(ConfiguracionServicioModal, { props: { guardar: vi.fn().mockResolvedValue(undefined), ...props } as never, global: { stubs } });
}
const boton = (wrapper: ReturnType<typeof montar>, texto: string) => wrapper.findAll('button').find((b) => b.text().includes(texto))!;

describe('ConfiguracionServicioModal', () => {
  it('muestra los pasos según el proveedor: con parámetros para ANAC y sin ellos para EUROCONTROL', () => {
    const anac = montar({ proveedores: [ANAC], servicio: existente });
    expect(anac.text()).toContain('Ficha de origen');
    const euro = montar({ proveedores: [EUROCONTROL], servicio: { ...existente, proveedor: 'EUROCONTROL', parametros: {} } });
    expect(euro.text()).not.toContain('Ficha de origen');
    expect(euro.text()).toContain('Planificación');
  });

  it('edita con el nombre en el título y entrega el valor al guardar, cerrando después', async () => {
    const guardar = vi.fn().mockResolvedValue(undefined);
    const wrapper = montar({ proveedores: [ANAC], servicio: existente, guardar });
    await boton(wrapper, 'Siguiente').trigger('click');
    await boton(wrapper, 'Siguiente').trigger('click');
    await boton(wrapper, 'Guardar Cambios').trigger('click');
    await flushPromises();
    expect(guardar).toHaveBeenCalledWith(existente);
    expect(wrapper.emitted('close')).toHaveLength(1);
  });

  it('si guardar rechaza, queda abierto con los valores cargados', async () => {
    const guardar = vi.fn().mockRejectedValue(new Error('falló'));
    const wrapper = montar({ proveedores: [ANAC], servicio: existente, guardar });
    await boton(wrapper, 'Siguiente').trigger('click');
    await boton(wrapper, 'Siguiente').trigger('click');
    await boton(wrapper, 'Guardar Cambios').trigger('click');
    await flushPromises();
    expect(wrapper.emitted('close')).toBeUndefined();
    expect(wrapper.get('[data-cron]').text()).toBe('0 4 1 * *|America/Argentina/Buenos_Aires');
  });

  it('no avanza sin nombre y muestra el error del paso', async () => {
    const wrapper = montar({ proveedores: [BTS] });
    await boton(wrapper, 'Siguiente').trigger('click');
    expect(wrapper.text()).toContain('El nombre es obligatorio.');
  });

  it('con varios proveedores deja elegir y cambia los pasos; con uno solo no ofrece elegir', async () => {
    const varios = montar({ proveedores: [OAG, BTS] });
    expect(varios.text()).toContain('Tramos');
    await varios.findAll('button').find((b) => b.text().includes('BTS ·'))!.trigger('click');
    // BTS no tiene parámetros: el mes se elige al ejecutar la carga.
    expect(varios.text()).not.toContain('Tramos');

    const uno = montar({ proveedores: [EUROCONTROL] });
    expect(uno.find('fieldset').exists()).toBe(false);
  });

  it('con el proveedor fijado no permite cambiarlo', () => {
    const wrapper = montar({ proveedores: [OAG, BTS], fijarProveedor: true });
    expect(wrapper.findAll('fieldset button').every((b) => b.attributes('disabled') !== undefined)).toBe(true);
  });
});
