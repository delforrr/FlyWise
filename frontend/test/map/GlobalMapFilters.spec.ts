import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick, defineComponent } from 'vue';
import GlobalMapFilters from '../../app/features/map/components/GlobalMapFilters.vue';
import { useGlobalMap } from '../../app/features/map/composables/useGlobalMap';
import { useFiltroPuntualidad } from '../../app/features/map/composables/useFiltroPuntualidad';

const modal = defineComponent({ props: ['open'], template: '<div v-if="open"><slot name="body"/><slot name="footer"/></div>' });
const button = defineComponent({
  props: ['label', 'disabled'], emits: ['click'], inheritAttrs: false,
  template: '<button :disabled="disabled" :aria-pressed="$attrs[\'aria-pressed\']" @click="$emit(\'click\')">{{ label }}</button>',
});
const grupo = defineComponent({ template: '<div><slot /></div>' });
const radios = defineComponent({
  props: ['modelValue', 'items', 'valueKey'], emits: ['update:modelValue'],
  template: '<div><input v-for="item in items" :key="item[valueKey]" type="radio" :value="item[valueKey]" :checked="modelValue === item[valueKey]" @change="$emit(\'update:modelValue\', item[valueKey])"></div>',
});
const menu = defineComponent({ name: 'CountryPicker', props: ['modelValue', 'items'], emits: ['update:modelValue'], template: '<div />' });
const slider = defineComponent({ name: 'RiesgoSlider', props: ['modelValue', 'step', 'min', 'max'], emits: ['update:modelValue'], template: '<div />' });
const campo = defineComponent({ template: '<div><slot /></div>' });
function render() {
  vi.stubGlobal('useGlobalMap', useGlobalMap);
  return mount(GlobalMapFilters, { global: { stubs: { UModal: modal, USlider: slider, UFormField: campo, USelectMenu: menu, UButton: button, UFieldGroup: grupo, URadioGroup: radios, UIcon: true } } });
}

describe('Global map filter draft', () => {
  it('cancels without applying and restores applied settings when reopened', async () => {
    const state = useGlobalMap(); state.isOpen.value = true;
    const wrapper = render();
    await wrapper.findAll('button').find(b => b.text() === 'Top 10')!.trigger('click');
    await wrapper.findAll('button').find(b => b.text() === 'Cancelar')!.trigger('click');
    expect(state.filter.value.limit).toBe(50); expect(wrapper.emitted('apply')).toBeUndefined();
    state.isOpen.value = true; await nextTick();
    expect(wrapper.findAll('button').find(b => b.text() === 'Top 50')!.attributes('aria-pressed')).toBe('true');
    wrapper.unmount();
  });
  it('requires different paises and emits only the activa mode fields', async () => {
    const state = useGlobalMap(); state.isOpen.value = true;
    const wrapper = render();
    await wrapper.get('input[type="radio"][value="paises"]').setValue();
    const apply = () => wrapper.findAll('button').find(b => b.text() === 'Aplicar filtros')!;
    expect(apply().attributes('disabled')).toBeDefined();
    wrapper.findAllComponents(menu)[0]!.vm.$emit('update:modelValue', 'ar');
    wrapper.findAllComponents(menu)[1]!.vm.$emit('update:modelValue', 'ar'); await nextTick();
    expect(apply().attributes('disabled')).toBeDefined();
    wrapper.findAllComponents(menu)[1]!.vm.$emit('update:modelValue', 'es'); await nextTick();
    await apply().trigger('click');
    expect(wrapper.emitted('apply')?.[0]).toEqual([{ mode: 'paises', limit: 50, paisOrigenId: 'ar', paisDestinoId: 'es' }]);
    await wrapper.get('input[type="radio"][value="global"]').setValue(); await apply().trigger('click');
    expect(wrapper.emitted('apply')?.[1]).toEqual([{ mode: 'global', limit: 50 }]);
    wrapper.unmount();
  });
  it('applies the selected numeric limit and guides an incomplete domestic search', async () => {
    const state = useGlobalMap(); state.isOpen.value = true;
    const wrapper = render();
    await wrapper.get('input[type="radio"][value="domestic"]').setValue();
    const apply = wrapper.findAll('button').find(b => b.text() === 'Aplicar filtros')!;
    expect(apply.attributes('disabled')).toBeDefined();
    expect(wrapper.get('output').text()).toContain('Selecciona un país');
    wrapper.findComponent(menu).vm.$emit('update:modelValue', 'ar');
    await wrapper.findAll('button').find(b => b.text() === 'Top 20')!.trigger('click');
    expect(wrapper.get('#map-limit-help').text()).toContain('Hasta 20 conexiones');
    await apply.trigger('click');
    expect(wrapper.emitted('apply')?.[0]).toEqual([{ mode: 'domestic', limit: 20, paisOrigenId: 'ar' }]);
    wrapper.unmount();
  });
  it('requires distinct continents before applying', async () => {
    const state = useGlobalMap(); state.isOpen.value = true;
    const wrapper = render();
    await wrapper.get('input[type="radio"][value="continents"]').setValue();
    const apply = wrapper.findAll('button').find(b => b.text() === 'Aplicar filtros')!;
    const pickers = wrapper.findAllComponents(menu);
    pickers[0]!.vm.$emit('update:modelValue', 'SA');
    pickers[1]!.vm.$emit('update:modelValue', 'SA'); await nextTick();
    expect(apply.attributes('disabled')).toBeDefined();
    pickers[1]!.vm.$emit('update:modelValue', 'EU'); await nextTick();
    await apply.trigger('click');
    expect(wrapper.emitted('apply')?.[0]).toEqual([{ mode: 'continents', limit: 50, continenteOrigen: 'SA', continenteDestino: 'EU' }]);
    wrapper.unmount();
  });
  it('ofrece el riesgo en pasos de 5, desactivado por defecto, y lo aplica al filtro de puntualidad', async () => {
    const state = useGlobalMap(); state.isOpen.value = true;
    const { filtro } = useFiltroPuntualidad();
    const wrapper = render();
    const control = wrapper.getComponent(slider);
    expect(control.props()).toMatchObject({ modelValue: 100, step: 5, min: 0, max: 100 });
    expect(wrapper.text()).toContain('Sin límite de riesgo');
    control.vm.$emit('update:modelValue', 30); await nextTick();
    expect(wrapper.text()).toContain('Riesgo de retraso menor a 30%');
    expect(filtro.value.riesgoMaximo).toBe(100);
    await wrapper.findAll('button').find(b => b.text() === 'Aplicar filtros')!.trigger('click');
    expect(filtro.value.riesgoMaximo).toBe(30);
    filtro.value.riesgoMaximo = 100;
    wrapper.unmount();
  });
});

it('muestra países localizados sin cambiar la identidad elegida ni los nombres originales', async () => {
  const { ref } = await import('vue');
  const { useCountryLocale } = await import('../../app/shared/composables/useCountryLocale');
  vi.stubGlobal('useCookie', () => ref('invalid'));
  const state = useGlobalMap();
  state.paises.value = [
    { id: 'gb', nombre: 'United Kingdom', codigoIso: 'GB', continent: 'EU' },
    { id: 'de', nombre: 'Germany', codigoIso: 'DE', continent: 'EU' },
    { id: 'unknown', nombre: 'Sin ISO', codigoIso: null, continent: 'EU' },
  ];
  state.filter.value = { mode: 'domestic', limit: 20, paisOrigenId: 'gb' };
  state.isOpen.value = true;
  const wrapper = render();
  const picker = wrapper.findComponent(menu);
  expect(picker.props('items')).toEqual([
    expect.objectContaining({ id: 'de', nombre: 'Alemania', searchNames: expect.stringContaining('Germany') }),
    expect.objectContaining({ id: 'gb', nombre: 'Reino Unido', searchNames: expect.stringContaining('United Kingdom') }),
    expect.objectContaining({ id: 'unknown', nombre: 'Sin ISO' }),
  ]);
  useCountryLocale().locale.value = 'en';
  await nextTick();
  expect(picker.props('modelValue')).toBe('gb');
  expect(picker.props('items')).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'gb', nombre: 'United Kingdom', searchNames: expect.stringContaining('Reino Unido') })]));
  expect(state.paises.value[0]?.nombre).toBe('United Kingdom');
  wrapper.unmount();
});
