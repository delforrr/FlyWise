import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import VincularCorrespondencias from '../../app/shared/components/data/VincularCorrespondencias.vue';

interface Fila { codigo: string }

const stubs = {
  UButton: { props: ['disabled'], template: '<button :disabled="disabled"><slot /></button>' },
  UFormField: { template: '<div><slot /></div>' },
  UAlert: { props: ['description'], template: '<div role="alert">{{ description }}</div>' },
  UEmpty: { props: ['title'], template: '<p data-test="vacio">{{ title }}</p>' },
  UPagination: { props: ['page', 'total'], template: '<nav data-test="paginacion">{{ page }}/{{ total }}</nav>' },
  UModal: { props: ['open', 'title'], template: '<div v-if="open" role="dialog" :aria-label="title"><slot name="body" /></div>' },
  SelectorCatalogo: {
    props: ['modelValue', 'recurso'],
    emits: ['update:modelValue'],
    template: `<button type="button" :data-recurso="recurso" @click="$emit('update:modelValue', 'entidad-1')">Elegir</button>`,
  },
};

function montar(props: Partial<{ filas: Fila[]; total: number; soloLectura: boolean; vincular: (fila: Fila, id: string) => Promise<unknown> }> = {}) {
  return mount(VincularCorrespondencias<Fila>, {
    props: {
      pagina: 1,
      filas: [{ codigo: 'AER' }],
      total: 1,
      cargando: false,
      describir: (fila: Fila) => ({ clave: fila.codigo, titulo: fila.codigo, detalle: 'Sin vincular' }),
      entidad: 'aerolineas',
      vincular: vi.fn().mockResolvedValue(undefined),
      etiqueta: 'Códigos',
      vacio: { titulo: 'Nada pendiente' },
      ...props,
    },
    global: { stubs },
  });
}

async function vincularPrimera(wrapper: ReturnType<typeof montar>) {
  await wrapper.findAll('button').find((b) => b.text() === 'Vincular')!.trigger('click');
  const dialogo = wrapper.get('[role="dialog"]');
  await dialogo.get('[data-recurso]').trigger('click');
  await dialogo.get('form').trigger('submit');
  await flushPromises();
}

describe('VincularCorrespondencias', () => {
  it('vincula con la entidad elegida y avisa al padre', async () => {
    const vincular = vi.fn().mockResolvedValue(undefined);
    const wrapper = montar({ vincular });
    expect(wrapper.text()).toContain('Sin vincular');
    await vincularPrimera(wrapper);
    expect(vincular).toHaveBeenCalledWith({ codigo: 'AER' }, 'entidad-1');
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    expect(wrapper.emitted('vinculada')).toEqual([[{ codigo: 'AER' }]]);
  });

  it('si falla deja el modal abierto con un mensaje legible', async () => {
    const vincular = vi.fn().mockRejectedValue(Object.assign(new Error('[PATCH] /api/x: 500'), { statusCode: 500 }));
    const wrapper = montar({ vincular });
    await vincularPrimera(wrapper);
    expect(wrapper.get('[role="dialog"] [role="alert"]').text()).toBe('No se pudo guardar la correspondencia.');
    expect(wrapper.emitted('vinculada')).toBeUndefined();
  });

  it('muestra el estado vacío, oculta el vínculo en solo lectura y pagina más de una página', () => {
    expect(montar({ filas: [], total: 0 }).get('[data-test="vacio"]').text()).toBe('Nada pendiente');
    expect(montar({ soloLectura: true }).findAll('button').some((b) => b.text() === 'Vincular')).toBe(false);
    expect(montar().find('[data-test="paginacion"]').exists()).toBe(false);
    expect(montar({ total: 45 }).get('[data-test="paginacion"]').text()).toBe('1/45');
  });
});
