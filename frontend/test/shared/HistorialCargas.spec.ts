import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import HistorialCargas from '~/shared/components/fuente/HistorialCargas.vue';
import { carga } from '../fixtures/fuente';

const stubs = {
  UBadge: { props: ['label'], template: '<span>{{ label }}</span>' },
  UButton: { emits: ['click'], template: '<button type="button" @click="$emit(\'click\')"><slot /></button>' },
  UCollapsible: {
    props: ['defaultOpen'],
    data() { return { abierto: this.defaultOpen as boolean }; },
    template: '<div><div data-disparador @click="abierto = !abierto"><slot /></div><slot v-if="abierto" name="content" /></div>',
  },
  UProgress: true, UEmpty: true,
};
const montar = (props: InstanceType<typeof HistorialCargas>['$props']) => mount(HistorialCargas, { props, global: { stubs } });

describe('HistorialCargas', () => {
  it('muestra la tasa de éxito de cada carga y la omite sin filas analizadas', () => {
    const vista = montar({ cargas: [
      carga({ id: 'a', tasaExitoPercent: 87.5 }),
      carga({ id: 'b', estado: 'failed', tasaExitoPercent: null }),
    ] });
    const filas = vista.findAll('li');
    expect(filas[0]!.text()).toContain('87,5 % de éxito');
    expect(filas[1]!.text()).not.toContain('de éxito');
  });

  it('por mes, pliega los grupos y deja abierto solo el más reciente', async () => {
    const vista = montar({ porMes: true, cargas: [
      carga({ id: 'n1', periodo: '2026-11' }),
      carga({ id: 'n2', periodo: '2026-11', estado: 'failed' }),
      carga({ id: 'o1', periodo: '2026-10' }),
    ] });
    const disparadores = vista.findAll('[data-disparador]');
    expect(disparadores).toHaveLength(2);
    expect(disparadores[0]!.text()).toContain('2 cargas · 1 con error');
    expect(disparadores[1]!.text()).toContain('1 carga');
    expect(vista.findAll('li')).toHaveLength(2);
    await disparadores[1]!.trigger('click');
    expect(vista.findAll('li')).toHaveLength(3);
  });
});
