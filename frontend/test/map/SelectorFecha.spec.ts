import { mount } from '@vue/test-utils';
import { ref } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import SelectorFecha from '../../app/features/map/components/search/SelectorFecha.vue';

const estado = vi.hoisted(() => ({ filtro: null as unknown, periodoVigente: null as unknown }));
vi.mock('~/features/map/composables/useFiltroPuntualidad', () => ({
  useFiltroPuntualidad: () => ({ ...estado, cargarOpciones: vi.fn() }),
}));

const UInput = {
  props: ['modelValue', 'type'], emits: ['update:modelValue'],
  template: '<div><input :type="type" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" /><slot name="trailing" /></div>',
};
const UButton = { props: ['ariaLabel'], emits: ['click'], template: '<button :aria-label="ariaLabel" @click="$emit(\'click\')" />' };

function montar(variante: 'hud' | 'hero', fecha = '', periodo: string | null = '2026-03') {
  estado.filtro = ref({ fecha, aerolineaId: '', riesgoMaximo: 100 });
  estado.periodoVigente = ref(periodo);
  return mount(SelectorFecha, { props: { variante }, global: { stubs: { UInput, UButton, UIcon: true } } });
}

describe('SelectorFecha', () => {
  it('sin fecha muestra el último mes publicado', () => {
    expect(montar('hero').text()).toContain('Último mes publicado: marzo de 2026');
  });

  it('con una fecha futura muestra el período efectivamente usado', async () => {
    const wrapper = montar('hero');
    await wrapper.get('input').setValue('2027-03-15');
    expect((estado.filtro as { value: { fecha: string } }).value.fecha).toBe('2027-03-15');
    expect(wrapper.text()).toContain('Datos de marzo de 2026');
  });

  it('avisa si el mes de la fecha no tiene datos y permite quitar la fecha', async () => {
    const wrapper = montar('hero', '2027-07-01', null);
    expect(wrapper.text()).toContain('Sin datos publicados para ese mes');
    await wrapper.get('button[aria-label="Quitar la fecha"]').trigger('click');
    expect((estado.filtro as { value: { fecha: string } }).value.fecha).toBe('');
  });

  it('la variante compacta expone el campo con nombre accesible', () => {
    const wrapper = montar('hud', '2027-03-15');
    expect(wrapper.find('input[type="date"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('marzo de 2026');
  });
});
