import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { h } from 'vue';
import TablaPaginada from '../../app/shared/components/data/TablaPaginada.vue';

interface Fila { id: string; nombre: string }

const stubs = {
  UCard: { template: '<div><slot name="header" /><slot /><slot name="footer" /></div>' },
  UButton: { template: '<button><slot /></button>' },
  UAlert: { props: ['description'], template: '<div role="alert">{{ description }}<slot name="actions" /></div>' },
  UEmpty: { props: ['title'], template: '<p data-test="vacio">{{ title }}</p>' },
  UPagination: { props: ['page'], emits: ['update:page'], template: '<button data-test="siguiente" @click="$emit(\'update:page\', page + 1)">›</button>' },
  UTable: {
    props: ['data', 'columns'],
    template: '<table><tr v-for="fila in data"><td v-for="c in columns"><slot :name="`${c.id}-cell`" :row="{ original: fila }" /></td></tr></table>',
  },
};

const filas = (n: number): Fila[] => Array.from({ length: n }, (_, i) => ({ id: `${i}`, nombre: `Fila ${i + 1}` }));

function montar(props: Partial<{ filas: Fila[]; total: number; cargando: boolean; error: string; pagina: number }> = {}) {
  return mount(TablaPaginada<Fila>, {
    props: {
      pagina: 1,
      filas: filas(2),
      columnas: [{ id: 'nombre', header: 'Nombre' }],
      total: 2,
      cargando: false,
      unidad: 'filas',
      porPagina: 2,
      vacio: { titulo: 'Sin filas' },
      ...props,
    },
    slots: {
      encabezado: () => h('input', { 'aria-label': 'Buscar' }),
      'nombre-cell': ({ row }: { row: { original: Fila } }) => h('strong', row.original.nombre),
    },
    global: { stubs },
  });
}

describe('TablaPaginada', () => {
  it('muestra encabezado, celdas propias y el total sin paginar si cabe en una página', () => {
    const wrapper = montar();
    expect(wrapper.find('input[aria-label="Buscar"]').exists()).toBe(true);
    expect(wrapper.findAll('strong').map((c) => c.text())).toEqual(['Fila 1', 'Fila 2']);
    expect(wrapper.text()).toContain('2 filas');
    expect(wrapper.find('[data-test="siguiente"]').exists()).toBe(false);
  });

  it('pagina con el rango visible y emite la página nueva', async () => {
    const wrapper = montar({ total: 5, pagina: 2 });
    expect(wrapper.text()).toContain('3–4 de 5 filas');
    await wrapper.get('[data-test="siguiente"]').trigger('click');
    expect(wrapper.emitted('update:pagina')).toEqual([[3]]);
  });

  it('muestra el vacío solo cuando no está cargando', () => {
    expect(montar({ filas: [], total: 0 }).get('[data-test="vacio"]').text()).toBe('Sin filas');
    expect(montar({ filas: [], total: 0, cargando: true }).find('[data-test="vacio"]').exists()).toBe(false);
  });

  it('ante un error ofrece reintentar y oculta tabla y pie', async () => {
    const wrapper = montar({ error: 'No se pudo leer.' });
    expect(wrapper.get('[role="alert"]').text()).toContain('No se pudo leer.');
    expect(wrapper.find('table').exists()).toBe(false);
    expect(wrapper.text()).not.toContain('2 filas');
    await wrapper.get('[role="alert"] button').trigger('click');
    expect(wrapper.emitted('reintentar')).toHaveLength(1);
  });
});
