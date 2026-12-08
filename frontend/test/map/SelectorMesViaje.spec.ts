import { mount } from '@vue/test-utils';
import { ref } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import SelectorMesViaje from '../../app/features/map/components/search/SelectorMesViaje.vue';

const estado = vi.hoisted(() => ({ filtro: null as unknown, periodoVigente: null as unknown, opciones: null as unknown }));
vi.mock('~/features/map/composables/useFiltroPuntualidad', () => ({
  useFiltroPuntualidad: () => ({ ...estado, cargarOpciones: vi.fn() }),
}));

const SelectorMesPopover = {
  props: ['modelValue'], emits: ['update:modelValue'],
  template: '<div><slot /><input :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" /></div>',
};
const UButton = { props: ['ariaLabel'], emits: ['click'], template: '<button :aria-label="ariaLabel" @click="$emit(\'click\')"><slot /></button>' };

function montar(variante: 'hud' | 'hero', fecha = '', periodo: string | null = '2026-03') {
  estado.filtro = ref({ fecha, aerolineaId: '', riesgoMaximo: 100 });
  estado.periodoVigente = ref(periodo);
  estado.opciones = ref({ publicados: ['2026-03'] });
  return mount(SelectorMesViaje, { props: { variante }, global: { stubs: { SelectorMesPopover, UButton, UIcon: true } } });
}

describe('SelectorMesViaje', () => {
  it('sin fecha muestra el último mes publicado', () => {
    expect(montar('hero').text()).toContain('Último mes publicado: marzo de 2026');
  });

  it('al elegir un mes futuro pide su día 1 y muestra el período usado', async () => {
    const wrapper = montar('hero');
    await wrapper.get('input').setValue('2027-03');
    expect((estado.filtro as { value: { fecha: string } }).value.fecha).toBe('2027-03-01');
    expect(wrapper.text()).toContain('Marzo de 2027');
    expect(wrapper.text()).toContain('Datos de marzo de 2026');
  });

  it('avisa si el mes no tiene datos y permite quitarlo', async () => {
    const wrapper = montar('hero', '2027-07-01', null);
    expect(wrapper.text()).toContain('Sin datos publicados para ese mes');
    await wrapper.get('button[aria-label="Quitar el mes"]').trigger('click');
    expect((estado.filtro as { value: { fecha: string } }).value.fecha).toBe('');
  });

  it('la variante compacta expone el selector con nombre accesible', () => {
    const wrapper = montar('hud', '2027-03-01');
    expect(wrapper.find('button[aria-label="Mes del viaje"]').text()).toBe('Marzo de 2027');
    expect(wrapper.text()).toContain('marzo de 2026');
  });
});
