import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { mount } from '@vue/test-utils';
import EtlPipelineTable from '../../app/features/etl/components/EtlPipelineTable.vue';
import type { ProcesoEtl } from '../../app/features/etl/types/etl';

const proceso = (n: number): ProcesoEtl => ({
  id: `p${n}`, nombre: `Proceso ${n}`, nombreConjunto: 'x', descripcion: '', icon: '', estado: 'success', progressPercent: 100,
  filasProcesadas: 0, totalEstimatedRows: 0, filasDescartadas: 0, lastSyncAt: null, nextScheduledSync: '', scheduleDescription: '',
  averageSpeedRowsPerSec: 0,
});

const Table = defineComponent({
  props: { data: Array },
  setup: props => () => h('ul', (props.data as ProcesoEtl[]).map(p => h('li', p.nombre))),
});
const Pagination = defineComponent({
  props: { page: Number },
  emits: ['update:page'],
  setup: (props, { emit }) => () => h('button', { 'aria-label': 'Página siguiente', onClick: () => emit('update:page', props.page! + 1) }),
});

function montar(pipelines: ProcesoEtl[]) {
  return mount(EtlPipelineTable, { props: { pipelines }, global: { stubs: { UTable: Table, UPagination: Pagination } } });
}

describe('EtlPipelineTable', () => {
  it('pagina de a diez procesos', async () => {
    const wrapper = montar(Array.from({ length: 15 }, (_, i) => proceso(i + 1)));
    expect(wrapper.findAll('li')).toHaveLength(10);
    await wrapper.get('[aria-label="Página siguiente"]').trigger('click');
    expect(wrapper.findAll('li').map(li => li.text())).toEqual(['Proceso 11', 'Proceso 12', 'Proceso 13', 'Proceso 14', 'Proceso 15']);
  });

  it('vuelve a la primera página cuando el filtro cambia los procesos', async () => {
    const wrapper = montar(Array.from({ length: 15 }, (_, i) => proceso(i + 1)));
    await wrapper.get('[aria-label="Página siguiente"]').trigger('click');
    await wrapper.setProps({ pipelines: [proceso(3), proceso(7)] });
    expect(wrapper.findAll('li').map(li => li.text())).toEqual(['Proceso 3', 'Proceso 7']);
  });

  it('conserva la página cuando el monitoreo refresca los mismos procesos', async () => {
    const procesos = Array.from({ length: 15 }, (_, i) => proceso(i + 1));
    const wrapper = montar(procesos);
    await wrapper.get('[aria-label="Página siguiente"]').trigger('click');
    await wrapper.setProps({ pipelines: procesos.map(p => ({ ...p, filasProcesadas: 5 })) });
    expect(wrapper.findAll('li')[0]!.text()).toBe('Proceso 11');
  });
});
