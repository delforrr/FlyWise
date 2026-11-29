import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import CorrespondenciasBts from '../../app/features/otp/components/CorrespondenciasBts.vue';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => request }));

const stubs = {
  UButton: { props: ['disabled', 'loading'], template: '<button :disabled="disabled"><slot /></button>' },
  UFormField: { template: '<div><slot /></div>' },
  UAlert: { props: ['description'], template: '<div role="alert">{{ description }}</div>' },
  UEmpty: { props: ['title'], template: '<p data-test="vacio">{{ title }}</p>' },
  UPagination: true,
  USelect: {
    props: ['modelValue', 'items'],
    emits: ['update:modelValue'],
    template: '<select :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><option v-for="i in items" :value="i.value">{{ i.label }}</option></select>',
  },
  UModal: { props: ['open', 'title'], template: '<div v-if="open" role="dialog" :aria-label="title"><slot name="body" /></div>' },
  SelectorCatalogo: {
    props: ['modelValue', 'recurso'],
    emits: ['update:modelValue'],
    template: '<button type="button" :data-recurso="recurso" @click="$emit(\'update:modelValue\', \'entidad-1\')">Elegir</button>',
  },
};

describe('Correspondencias BTS', () => {
  it('lista códigos pendientes por tipo y vincula con el catálogo', async () => {
    request.mockReset().mockImplementation(async (_path: string, options?: { method?: string; query?: { tipo: string } }) =>
      options?.method === 'PATCH' ? {} : options?.query?.tipo === 'operadores'
        ? { datos: [{ identificador: '19805', codigo: 'AA' }], total: 1 }
        : { datos: [{ identificador: '10397', codigo: 'ATL' }], total: 1 });
    const wrapper = mount(CorrespondenciasBts, { global: { stubs } });
    await flushPromises();
    expect(wrapper.text()).toContain('ATL');

    await wrapper.get('select').setValue('operadores');
    await flushPromises();
    expect(wrapper.text()).toContain('AA');
    await wrapper.findAll('button').find((b) => b.text() === 'Vincular')!.trigger('click');
    const dialogo = wrapper.get('[role="dialog"]');
    expect(dialogo.get('[data-recurso]').attributes('data-recurso')).toBe('aerolineas');
    await dialogo.get('[data-recurso]').trigger('click');
    await dialogo.get('form').trigger('submit');
    await flushPromises();
    expect(request).toHaveBeenCalledWith('/administracion/bts/correspondencias', {
      method: 'PATCH', body: { tipo: 'operadores', identificador: '19805', entidadId: 'entidad-1' },
    });
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(wrapper.text()).toContain('Correspondencia guardada.');
  });

  it('muestra un estado vacío sin pendientes y un error legible si falla', async () => {
    request.mockReset().mockResolvedValue({ datos: [], total: 0 });
    const vacio = mount(CorrespondenciasBts, { global: { stubs } });
    await flushPromises();
    expect(vacio.get('[data-test="vacio"]').text()).toBe('No hay códigos BTS pendientes de vincular');

    request.mockReset().mockRejectedValue(new Error('[GET] "/api/administracion/bts/correspondencias": 500'));
    const fallo = mount(CorrespondenciasBts, { global: { stubs } });
    await flushPromises();
    expect(fallo.get('[role="alert"]').text()).toBe('No se pudieron cargar las correspondencias de BTS.');
  });
});
