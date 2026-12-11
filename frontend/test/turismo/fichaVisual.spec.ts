import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, nextTick, ref } from 'vue';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import GaleriaDestino from '../../app/features/turismo/components/GaleriaDestino.vue';
import IndiceFicha from '../../app/features/turismo/components/IndiceFicha.vue';
import LeyendaMapa from '../../app/features/turismo/components/LeyendaMapa.vue';
import SeccionGuia from '../../app/features/turismo/components/SeccionGuia.vue';
import LlegadasDestino from '../../app/features/turismo/components/LlegadasDestino.vue';
import { useAtraccionElegida } from '../../app/features/turismo/composables/useAtraccionElegida';
import { useContador } from '../../app/features/turismo/composables/useContador';
import { useRevelar } from '../../app/features/turismo/composables/useRevelar';
import { useSeccionActiva } from '../../app/features/turismo/composables/useSeccionActiva';
import { indiceFicha, partirIntroduccion, seccionesDelMapa } from '../../app/features/turismo/utils/presentacionTurismo';
import type { ImagenGaleria } from '../../app/features/turismo/types/turismo';
import { fichaFixture, listado, llegada } from './fixtures';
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

// UCarousel de Nuxt UI (Embla) no corre en happy-dom: el doble pinta las fotos y su API
// mueve la selección en círculo, como el visor con `loop`.
const UCarousel = defineComponent({
  props: { items: { type: Array, default: () => [] }, startIndex: { type: Number, default: 0 } },
  emits: ['select'],
  setup(props, { slots, emit, expose }) {
    let actual = props.startIndex;
    const mover = (paso: number) => {
      actual = (actual + paso + props.items.length) % props.items.length;
      emit('select', actual);
    };
    expose({ emblaApi: { scrollNext: () => mover(1), scrollPrev: () => mover(-1) } });
    return () => h('ul', props.items.map((item, index) => h('li', slots.default?.({ item, index }))));
  },
});

describe('GaleriaDestino', () => {
  it('abre la foto elegida y se recorre con las flechas, en círculo', async () => {
    const wrapper = mount(GaleriaDestino, {
      props: { fotos: [foto(1), foto(2), foto(3)], ciudad: 'Madrid' },
      global: { stubs: { ...stubsUi, UModal, UCarousel } },
      attachTo: document.body,
    });
    const botones = wrapper.findAll('ul button');
    expect(botones[1].attributes('aria-label')).toBe('Ver foto 2 de 3: Lugar 2');
    await botones[1].trigger('click');
    expect(wrapper.get('[role="dialog"] h2').text()).toBe('Lugar 2');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    await wrapper.vm.$nextTick();
    expect(wrapper.get('[role="dialog"] h2').text()).toBe('Lugar 3');
    expect(wrapper.get('[role="dialog"] p').text()).toContain('Foto 3 de 3');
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
    // El observador se crea en el flush posterior al montaje, cuando las secciones ya se
    // recogieron del documento.
    await nextTick();
    await nextTick();
    avisar([{ target: { id: 'b' }, isIntersecting: true }]);
    expect(activa.value).toBe('b');
    avisar([{ target: { id: 'a' }, isIntersecting: true }]);
    expect(activa.value).toBe('a');
    // Al salir todas de la franja se mantiene la última leída.
    avisar([{ target: { id: 'a' }, isIntersecting: false }, { target: { id: 'b' }, isIntersecting: false }]);
    expect(activa.value).toBe('a');
  });

  it('reobserva las secciones cuando cambia el índice tras el montaje', async () => {
    const observados: string[] = [];
    vi.stubGlobal('IntersectionObserver', class {
      observe(el: HTMLElement) { observados.push(el.id); }
      disconnect() {}
    });
    document.body.innerHTML = '<section id="a"></section><section id="c"></section>';
    const ids = ref(['a']);
    mount(defineComponent({
      setup() {
        useSeccionActiva(ids);
        return () => null;
      },
    }));
    await nextTick();
    await nextTick();
    expect(observados).toEqual(['a']);
    ids.value = ['a', 'c'];
    await nextTick();
    await nextTick();
    expect(observados).toEqual(['a', 'a', 'c']);
  });
});

describe('partirIntroduccion', () => {
  it('separa la primera oración sin cortar en abreviaturas, salvo que sea muy larga', () => {
    expect(partirIntroduccion('Madrid es la capital. Tiene museos.')).toEqual({ destacado: 'Madrid es la capital.', resto: 'Tiene museos.' });
    expect(partirIntroduccion('Corto.')).toEqual({ destacado: 'Corto.', resto: '' });
    const larga = `${'palabra '.repeat(40)}fin. Otra.`;
    expect(partirIntroduccion(larga)).toEqual({ destacado: null, resto: larga.trim() });
  });
});

describe('useRevelar', () => {
  const montar = async (top: number) => {
    let avisar: (entradas: { isIntersecting: boolean }[]) => void = () => undefined;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: typeof avisar) { avisar = callback; }
      observe() {}
      disconnect() {}
    });
    const el = document.createElement('section');
    el.getBoundingClientRect = () => ({ top } as DOMRect);
    let oculto = ref(false);
    mount(defineComponent({
      setup() {
        oculto = useRevelar(ref(el));
        return () => null;
      },
    }));
    // useIntersectionObserver crea el observador en el flush posterior al montaje.
    await nextTick();
    return { oculto, entrar: () => avisar([{ isIntersecting: true }]) };
  };

  it('oculta lo que está debajo de la pantalla y lo revela al entrar, una vez', async () => {
    const { oculto, entrar } = await montar(window.innerHeight + 200);
    expect(oculto.value).toBe(true);
    entrar();
    expect(oculto.value).toBe(false);
  });

  it('no oculta lo que ya se ve al montarse', async () => {
    expect((await montar(10)).oculto.value).toBe(false);
  });
});

describe('LlegadasDestino paginada', () => {
  it('«Ver más» suma de a 5 y «Ver menos» vuelve al principio', async () => {
    const llegadas = Array.from({ length: 15 }, (_, i) => llegada(`A${String(i).padStart(2, '0')}`));
    const wrapper = mount(LlegadasDestino, {
      props: { llegadas: { periodo: '2026-10', origen: null, llegadas }, ciudad: 'Buenos Aires' },
      global: { stubs: stubsUi },
    });
    const filas = () => wrapper.findAll('#lista-llegadas > li').length;
    const boton = (texto: string) => wrapper.findAll('button').find((b) => b.text().startsWith(texto));
    expect(filas()).toBe(8);
    expect(boton('Ver más')?.text()).toBe('Ver más (5)');
    await boton('Ver más')!.trigger('click');
    expect(filas()).toBe(13);
    expect(boton('Ver más')?.text()).toBe('Ver más (2)');
    await boton('Ver más')!.trigger('click');
    expect(filas()).toBe(15);
    expect(boton('Ver más')).toBeUndefined();
    expect(wrapper.text()).toContain('15 de 15');
    await boton('Ver menos')!.trigger('click');
    expect(filas()).toBe(8);
  });
});

describe('fotos y «Ver en el mapa» de los listados', () => {
  it('el listado muestra su foto con crédito y pide verse en el mapa', async () => {
    const imagen = { url: 'https://upload.wikimedia.org/c.jpg', ancho: 480, alto: 320, pagina: 'https://commons.wikimedia.org/wiki/File:C.jpg', autor: 'Ana', licencia: 'CC BY 4.0', licenciaUrl: null };
    const conFoto = listado('Cabildo', { lat: -34.6, lon: -58.37, imagen });
    const wrapper = mount(SeccionGuia, {
      props: { seccion: { clave: 'ver', listados: [conFoto, listado('Sin mapa')], parrafos: [] }, listaId: 'l' },
      global: { stubs: stubsUi },
    });
    const enlace = wrapper.get(`a[href="${imagen.pagina}"]`);
    expect(enlace.attributes('title')).toBe('Foto: Ana · CC BY 4.0');
    const botones = wrapper.findAll('button').filter((b) => b.text() === 'Ver en el mapa');
    expect(botones).toHaveLength(1);
    await botones[0]!.trigger('click');
    expect(wrapper.emitted('ver-en-mapa')?.[0]).toEqual([conFoto]);
  });

  it('elegir una atracción la guarda con un contador para repetirla', () => {
    const { elegida, elegir } = useAtraccionElegida();
    elegir({ nombre: 'Cabildo', lat: -34.6, lon: -58.37 });
    elegir({ nombre: 'Cabildo', lat: -34.6, lon: -58.37 });
    expect(elegida.value).toEqual({ nombre: 'Cabildo', lat: -34.6, lon: -58.37, vez: 2 });
    elegir({ nombre: 'Sin lugar', lat: null, lon: null });
    expect(elegida.value?.nombre).toBe('Cabildo');
  });
});

describe('leyenda del mapa', () => {
  it('cuenta los puntos por sección en el orden de la guía', () => {
    const punto = (clave: 'ver' | 'comer') => ({ nombre: clave, descripcion: null, clave, seccion: '', lat: 0, lon: 0, imagen: null });
    expect(seccionesDelMapa([punto('comer'), punto('ver'), punto('comer')]).map(({ clave, cantidad }) => [clave, cantidad]))
      .toEqual([['ver', 1], ['comer', 2]]);
  });

  it('cada sección es un botón que oculta y vuelve a mostrar sus puntos', async () => {
    const wrapper = mount(LeyendaMapa, {
      props: {
        secciones: [{ clave: 'ver', titulo: 'Ver', color: '#257de0', cantidad: 3 }],
        aeropuertos: ['MAD'],
        ocultas: [],
        'onUpdate:ocultas': (valor: string[]) => wrapper.setProps({ ocultas: valor as never }),
      },
      global: { stubs: stubsUi },
    });
    const boton = wrapper.get('button');
    expect(boton.attributes('aria-pressed')).toBe('true');
    await boton.trigger('click');
    expect(wrapper.props('ocultas')).toEqual(['ver']);
    expect(wrapper.get('button').attributes('aria-pressed')).toBe('false');
  });

  it('cada aeropuerto es un botón que pide verlo en el mapa', async () => {
    const wrapper = mount(LeyendaMapa, {
      props: { secciones: [], aeropuertos: ['MAD', 'TOJ'] },
      global: { stubs: stubsUi },
    });
    const botones = wrapper.findAll('[aria-label="Ver aeropuertos en el mapa"] button');
    expect(botones.map((b) => b.text())).toEqual(['MAD', 'TOJ']);
    await botones[1]!.trigger('click');
    expect(wrapper.emitted('verAeropuerto')).toEqual([['TOJ']]);
  });
});

describe('useContador', () => {
  it('espera en 0 debajo de la pantalla y sube hasta el valor al entrar', async () => {
    let avisar: (entradas: { isIntersecting: boolean }[]) => void = () => undefined;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: typeof avisar) { avisar = callback; }
      observe() {}
      disconnect() {}
    });
    vi.useFakeTimers();
    const el = document.createElement('span');
    el.getBoundingClientRect = () => ({ top: window.innerHeight + 300 } as DOMRect);
    let valor = ref(0);
    mount(defineComponent({
      setup() {
        valor = useContador(() => 42, ref(el));
        return () => null;
      },
    }));
    await nextTick();
    expect(valor.value).toBe(0);
    avisar([{ isIntersecting: true }]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(valor.value).toBe(42);
    vi.useRealTimers();
  });

  it('sin elemento muestra el valor final desde el primer render', () => {
    let valor = ref(0);
    mount(defineComponent({
      setup() {
        valor = useContador(() => 7);
        return () => null;
      },
    }));
    expect(valor.value).toBe(7);
  });
});

describe('IndiceFicha', () => {
  it('en la fila desplazable de móvil centra el chip de la sección activa', async () => {
    const wrapper = mount(IndiceFicha, {
      props: { entradas: [{ id: 'resumen', titulo: 'Resumen', icono: 'i' }, { id: 'clima', titulo: 'Clima', icono: 'i' }], activa: null },
      global: { stubs: stubsUi },
    });
    const lista = wrapper.get('ul').element;
    Object.defineProperty(lista, 'scrollWidth', { value: 800 });
    Object.defineProperty(lista, 'clientWidth', { value: 390 });
    const chip = wrapper.get('a[href="#clima"]').element as HTMLElement;
    chip.scrollIntoView = vi.fn();
    await wrapper.setProps({ activa: 'clima' });
    expect(chip.scrollIntoView).toHaveBeenCalledWith(expect.objectContaining({ inline: 'center', block: 'nearest' }));
  });
});
