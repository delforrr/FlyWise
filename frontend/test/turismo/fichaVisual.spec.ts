import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, ref } from 'vue';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import GaleriaDestino from '../../app/features/turismo/components/GaleriaDestino.vue';
import LlegadasDestino from '../../app/features/turismo/components/LlegadasDestino.vue';
import { useSeccionActiva } from '../../app/features/turismo/composables/useSeccionActiva';
import { indiceFicha } from '../../app/features/turismo/utils/presentacionTurismo';
import type { ImagenGaleria } from '../../app/features/turismo/types/turismo';
import { fichaFixture, llegada } from './fixtures';
import { stubsUi } from './stubs';

enableAutoUnmount(afterEach);
afterEach(() => vi.unstubAllGlobals());

const foto = (n: number): ImagenGaleria => ({
  url: `https://upload.wikimedia.org/${n}.jpg`, ancho: 1280, alto: 853, pagina: `https://commons.wikimedia.org/wiki/File:${n}.jpg`,
  autor: `Autor ${n}`, licencia: 'CC BY-SA 4.0', licenciaUrl: null, leyenda: n === 1 ? null : `Lugar ${n}`,
});
const UModal = defineComponent({
  props: { open: Boolean, title: String, description: String },
  setup(props, { slots }) {
    return () => (props.open ? h('div', { role: 'dialog' }, [h('h2', props.title), h('p', props.description), slots.body?.()]) : null);
  },
});

describe('GaleriaDestino', () => {
  it('abre la foto elegida y se recorre con las flechas, en círculo', async () => {
    const wrapper = mount(GaleriaDestino, {
      props: { fotos: [foto(1), foto(2), foto(3)], ciudad: 'Madrid' },
      global: { stubs: { ...stubsUi, UModal } },
      attachTo: document.body,
    });
    const botones = wrapper.findAll('ul button');
    expect(botones[1].attributes('aria-label')).toBe('Ver foto 2 de 3: Lugar 2');
    await botones[1].trigger('click');
    expect(wrapper.get('[role="dialog"] h2').text()).toBe('Lugar 2');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await wrapper.vm.$nextTick();
    expect(wrapper.get('[role="dialog"] img').attributes('alt')).toBe('Lugar 3');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await wrapper.vm.$nextTick();
    // Sin leyenda, el título nombra la ciudad; la atribución sigue a la foto.
    expect(wrapper.get('[role="dialog"] h2').text()).toBe('Fotos de Madrid');
    expect(wrapper.get('[role="dialog"] figcaption').text()).toContain('Autor 1');
  });
});

describe('LlegadasDestino', () => {
  it('cada llegada con OTP-15 lleva un medidor del largo de su puntualidad', () => {
    const wrapper = mount(LlegadasDestino, {
      props: {
        llegadas: { periodo: '2026-10', origen: null, llegadas: [llegada('MIA', { otp15: 91, nivel: 'ALTA' }), llegada('GRU')] },
        ciudad: 'Buenos Aires',
      },
      global: { stubs: stubsUi },
    });
    const medidores = wrapper.findAll('.medidor-otp');
    expect(medidores).toHaveLength(1);
    expect(medidores[0].attributes('style')).toContain('width: 91%');
  });
});

describe('índice de la ficha', () => {
  it('suma «Fotos» solo si hay galería', () => {
    expect(indiceFicha(fichaFixture({ galeria: [foto(1)] })).map(e => e.id).slice(0, 2)).toEqual(['resumen', 'galeria']);
    expect(indiceFicha(fichaFixture()).map(e => e.id)).not.toContain('galeria');
  });

  it('marca la primera sección del índice que cruza la franja de lectura', async () => {
    let avisar: (entradas: { target: { id: string }; isIntersecting: boolean }[]) => void = () => undefined;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: typeof avisar) { avisar = callback; }
      observe() {}
      disconnect() {}
    });
    document.body.innerHTML = '<section id="a"></section><section id="b"></section>';
    let activa = ref<string | null>(null);
    mount(defineComponent({
      setup() {
        activa = useSeccionActiva(['a', 'b']);
        return () => null;
      },
    }));
    avisar([{ target: { id: 'b' }, isIntersecting: true }]);
    expect(activa.value).toBe('b');
    avisar([{ target: { id: 'a' }, isIntersecting: true }]);
    expect(activa.value).toBe('a');
    // Al salir todas de la franja se mantiene la última leída.
    avisar([{ target: { id: 'a' }, isIntersecting: false }, { target: { id: 'b' }, isIntersecting: false }]);
    expect(activa.value).toBe('a');
  });
});
