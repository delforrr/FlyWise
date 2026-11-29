import { mount } from '@vue/test-utils';
import { ref } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import SelectorMes from '../../app/features/rutas/components/search/SelectorMes.vue';

const estado = vi.hoisted(() => ({ filtro: null as unknown, opciones: null as unknown, periodoVigente: null as unknown }));
vi.mock('~/features/mapa-vuelos/composables/useFiltroPuntualidad', () => ({
  useFiltroPuntualidad: () => ({ ...estado, cargarOpciones: vi.fn() }),
}));

function montar(variante: 'hud' | 'hero') {
  estado.filtro = ref({ periodo: '', aerolineaId: '' });
  estado.periodoVigente = ref('2026-10');
  estado.opciones = ref({ periodoInicial: '2026-10', periodos: ['2026-09', '2026-10'], publicados: ['2026-10'], aerolineas: [] });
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

  it('marca los meses con puntualidad publicada y deja elegir los de la ventana sin datos', () => {
    const wrapper = montar('hud');
    const etiquetas = wrapper.findAll('[role="group"] button').map((boton) => boton.attributes('aria-label'));
    expect(etiquetas).toContain('Octubre de 2026, con puntualidad publicada');
    expect(etiquetas).toContain('Septiembre de 2026, sin puntualidad publicada');
    expect(etiquetas).toContain('Noviembre de 2026, fuera de los doce meses cerrados');
    expect(wrapper.text()).toContain('oct 2026');
    wrapper.unmount();
  });

  it('no acepta meses fuera de la ventana de doce meses cerrados', async () => {
    const wrapper = montar('hud');
    const noviembre = wrapper.findAll('[role="group"] button').find((boton) => boton.text() === 'nov')!;
    expect(noviembre.attributes('disabled')).toBeDefined();
    // Aunque el botón se habilitara, elegir() rechaza el mes.
    (noviembre.element as HTMLButtonElement).disabled = false;
    await noviembre.trigger('click');
    expect(estado.filtro.value.periodo).toBe('');
    wrapper.unmount();
  });
});
