import { mount } from '@vue/test-utils';
import { ref } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import SelectorMes from '../../app/features/route-audit/components/search/SelectorMes.vue';

const estado = vi.hoisted(() => ({ filtro: null as any, opciones: null as any, periodoVigente: null as any }));
vi.mock('~/features/flight-map/composables/useFiltroPuntualidad', () => ({
  useFiltroPuntualidad: () => ({ ...estado, cargarOpciones: vi.fn() }),
}));

function montar(variante: 'hud' | 'hero') {
  estado.filtro = ref({ periodo: '', aerolineaId: '' });
  estado.periodoVigente = ref('2026-10');
  estado.opciones = ref({ periodos: ['2026-09', '2026-10'], aerolineas: [] });
  return mount(SelectorMes, {
    props: { variante },
    global: { stubs: {
      UPopover: { template: '<div><slot /><slot name="content" /></div>' },
      UButton: { props: ['label', 'disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')">{{ label }}<slot /></button>' },
      UIcon: true,
    } },
  });
}

describe('SelectorMes', () => {
  it('muestra el último mes publicado y solo habilita los meses con datos', () => {
    const wrapper = montar('hero');
    expect(wrapper.text()).toContain('Octubre de 2026');
    const habilitados = wrapper.findAll('[role="group"] button').filter((boton) => boton.attributes('disabled') === undefined);
    expect(habilitados.map((boton) => boton.text())).toEqual(['sept', 'oct']);
    wrapper.unmount();
  });

  it('elige un mes y vuelve al último publicado', async () => {
    const wrapper = montar('hud');
    const filtro = estado.filtro;
    await wrapper.findAll('[role="group"] button').find((boton) => boton.text() === 'sept')!.trigger('click');
    expect(filtro.value.periodo).toBe('2026-09');
    await wrapper.findAll('button').find((boton) => boton.text() === 'Último publicado')!.trigger('click');
    expect(filtro.value.periodo).toBe('');
    wrapper.unmount();
  });
});
