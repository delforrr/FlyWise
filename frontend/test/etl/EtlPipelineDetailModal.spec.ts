import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { mount } from '@vue/test-utils';
import EtlPipelineDetailModal from '../../app/features/etl/components/EtlPipelineDetailModal.vue';
import type { ProcesoEtl } from '../../app/features/etl/types/etl';

const proceso = (cambios: Partial<ProcesoEtl> = {}): ProcesoEtl => ({
  id: 'proceso-1', nombre: 'Aeropuertos OurAirports', proveedor: 'OurAirports', descripcion: 'Catálogo mundial',
  icon: 'i-lucide-plane', estado: 'success', progressPercent: 100, filasProcesadas: 300, totalEstimatedRows: 400,
  filasDescartadas: 100, lastSyncAt: '2026-11-28T07:00:00Z', nextScheduledSync: '29/11/2026 04:00',
  scheduleDescription: 'Todos los días a las 04:00', averageSpeedRowsPerSec: 4, ...cambios,
});

const Modal = defineComponent({
  props: { open: Boolean, title: String },
  emits: ['update:open'],
  setup(props, { slots }) {
    return () => props.open ? h('div', { role: 'dialog', 'aria-label': props.title }, [slots.body?.(), slots.footer?.()]) : null;
  },
});
const Button = defineComponent({
  props: { to: String },
  emits: ['click'],
  setup(props, { slots, emit }) {
    return () => props.to ? h('a', { href: props.to }, slots.default?.()) : h('button', { onClick: () => emit('click') }, slots.default?.());
  },
});

function montar(props: { isOpen: boolean; proceso: ProcesoEtl | null }) {
  return mount(EtlPipelineDetailModal, { props, global: { stubs: {
    UModal: Modal, UButton: Button, UBadge: { template: '<span><slot/></span>' }, UIcon: true, UProgress: true,
  } } });
}

describe('detalle de un servicio ETL', () => {
  it('no abre sin proceso', () => {
    expect(montar({ isOpen: true, proceso: null }).find('[role=dialog]').exists()).toBe(false);
  });

  it('muestra identidad, métricas, tasa de descarte y cronograma', () => {
    const wrapper = montar({ isOpen: true, proceso: proceso() });
    expect(wrapper.get('[role=dialog]').attributes('aria-label')).toBe('Detalle — Aeropuertos OurAirports');
    const texto = wrapper.text();
    for (const esperado of ['OurAirports', 'Catálogo mundial', 'Completada', '300', 'de 400 leídas',
      '(25,0\u00a0%)', 'No se cargaron', '28/11/26', 'Duró unos 1m 15s',
      '29/11/2026 04:00', 'Todos los días a las 04:00']) expect(texto).toContain(esperado);
    expect(wrapper.get('a').attributes('href')).toBe('/admin/servicios');
  });

  it.each([
    [{ estado: 'running' } as const, 'Sincronizando'],
    [{ estado: 'success', estadoEjecucion: 'pending' } as const, 'En cola'],
    [{ estado: 'pausado' } as const, 'Pausado'],
    [{ estado: 'error' } as const, 'Fallida'],
    [{ estado: 'idle' } as const, 'En espera'],
  ])('traduce el estado %o', (cambios, etiqueta) => {
    expect(montar({ isOpen: true, proceso: proceso(cambios) }).get('[role=status]').text()).toContain(etiqueta);
  });

  it('muestra el error de una ejecución fallida', () => {
    const wrapper = montar({ isOpen: true, proceso: proceso({ estado: 'error', currentStepMessage: 'Fuente caída' }) });
    expect(wrapper.get('[role=alert]').text()).toBe('Fuente caída');
  });

  it('sin descartes ni velocidad muestra los textos por defecto', () => {
    const wrapper = montar({ isOpen: true, proceso: proceso({ filasDescartadas: 0, averageSpeedRowsPerSec: 0, lastSyncAt: null }) });
    const texto = wrapper.text();
    for (const esperado of ['(0,0\u00a0%)', 'Sin descartes registrados', 'Todo en orden', 'Todavía no se cargó'])
      expect(texto).toContain(esperado);
    expect(texto).not.toContain('Ver descartes');
  });

  it('en curso no da la carga por buena y enlaza al avance real', () => {
    const wrapper = montar({ isOpen: true, proceso: proceso({ proveedor: 'OAG', estado: 'running', filasDescartadas: 0 }) });
    expect(wrapper.text()).toContain('En proceso');
    expect(wrapper.text()).not.toContain('Todo en orden');
    expect(wrapper.find('a[href="/admin/indicadores?fuente=oag"]').text()).toBe('Ver progreso');
  });

  it('emite ver descartes y cerrar', async () => {
    const actual = proceso();
    const wrapper = montar({ isOpen: true, proceso: actual });
    await wrapper.findAll('button').find(b => b.text() === 'Ver descartes')!.trigger('click');
    await wrapper.findAll('button').find(b => b.text() === 'Cerrar')!.trigger('click');
    wrapper.findComponent(Modal).vm.$emit('update:open', false);
    expect(wrapper.emitted('view-discarded')).toEqual([[actual]]);
    expect(wrapper.emitted('close')).toHaveLength(2);
  });
});
