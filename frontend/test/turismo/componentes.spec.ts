import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import BloqueFicha from '../../app/features/turismo/components/BloqueFicha.vue';
import LlegadasDestino from '../../app/features/turismo/components/LlegadasDestino.vue';
import PortadaDestino from '../../app/features/turismo/components/PortadaDestino.vue';
import SeccionGuia from '../../app/features/turismo/components/SeccionGuia.vue';
import { fichaFixture, listado, llegada } from './fixtures';
import { stubsUi } from './stubs';

const global = { stubs: stubsUi };

describe('SeccionGuia', () => {
  it('muestra 8 listados y «Ver todos» despliega el resto', async () => {
    const listados = Array.from({ length: 12 }, (_, i) => listado(`Lugar ${i + 1}`));
    const wrapper = mount(SeccionGuia, { props: { seccion: { clave: 'ver', listados, parrafos: [] }, listaId: 'lista-ver' }, global });
    expect(wrapper.findAll('li')).toHaveLength(8);
    const boton = wrapper.get('button');
    expect(boton.text()).toBe('Ver todos (12)');
    expect(boton.attributes('aria-expanded')).toBe('false');
    expect(boton.attributes('aria-controls')).toBe('lista-ver');
    await boton.trigger('click');
    expect(wrapper.findAll('li')).toHaveLength(12);
    expect(wrapper.get('button').text()).toBe('Ver menos');
  });

  it('sin listados muestra la prosa y los enlaces externos abren aparte', () => {
    const wrapper = mount(SeccionGuia, {
      props: {
        seccion: { clave: 'seguridad', listados: [listado('Museo', { url: 'https://museo.example' })], parrafos: ['Evitá zonas aisladas de noche.'] },
        listaId: 'lista-seguridad',
      },
      global,
    });
    expect(wrapper.find('button').exists()).toBe(false);
    expect(wrapper.get('a').attributes()).toMatchObject({ href: 'https://museo.example', rel: 'noopener noreferrer', target: '_blank' });
    expect(wrapper.text()).toContain('Evitá zonas aisladas de noche.');
  });
});

describe('LlegadasDestino', () => {
  it('destaca el par buscado y ofrece volver al mapa', () => {
    const llegadas = { periodo: '2026-10', origen: 'MIA', llegadas: [llegada('MIA', { destacada: true, otp15: 80, nivel: 'MEDIA' }), llegada('GRU')] };
    const wrapper = mount(LlegadasDestino, { props: { llegadas, ciudad: 'Buenos Aires' }, global });
    const [primera] = wrapper.findAll('li');
    expect(primera!.text()).toContain('MIA → EZE');
    expect(primera!.text()).toContain('Tu ruta');
    expect(primera!.classes()).toContain('border-primary');
    expect(wrapper.text()).toContain('octubre de 2026');
    expect(wrapper.get('a[href="/explorar"]').text()).toBe('Volver al mapa');
  });

  it('avisa si el origen buscado no tiene vuelo directo', () => {
    const llegadas = { periodo: null, origen: 'SCL', llegadas: [llegada('GRU')] };
    const wrapper = mount(LlegadasDestino, { props: { llegadas, ciudad: 'Buenos Aires' }, global });
    expect(wrapper.text()).toContain('No hay vuelo directo desde SCL a Buenos Aires');
    expect(wrapper.text()).toContain('Todavía no hay puntualidad publicada');
  });
});

describe('PortadaDestino', () => {
  it('atribuye la foto y aclara cuando la guía está en inglés', () => {
    const base = fichaFixture();
    const ficha = fichaFixture({ guia: { ...base.guia!, idioma: 'en', introduccion: 'Capital of Argentina.' } });
    const wrapper = mount(PortadaDestino, { props: { ficha, iata: 'EZE' }, global });
    expect(wrapper.get('h1').text()).toBe('Buenos Aires');
    expect(wrapper.get('figcaption').text()).toContain('Pablo Dodda');
    expect(wrapper.get('figcaption a[rel~="license"]').attributes('href')).toBe('https://creativecommons.org/licenses/by/2.0');
    expect(wrapper.text()).toContain('el contenido está en inglés');
    expect(wrapper.get('p[lang="en"]').text()).toBe('Capital of Argentina.');
  });

  it('mientras carga anuncia el destino pedido', () => {
    const wrapper = mount(PortadaDestino, { props: { ficha: null, iata: 'EZE' }, global });
    expect(wrapper.get('[role="status"]').text()).toContain('Cargando el destino EZE');
  });
});

describe('BloqueFicha', () => {
  const montar = (estado: 'cargando' | 'error' | 'vacio' | 'listo') => mount(BloqueFicha, {
    props: { id: 'datos', titulo: 'Datos prácticos', icono: 'x', estado, mensajeVacio: 'Sin datos.' },
    slots: { default: '<p>contenido</p>', fuente: 'Fuente: Wikidata' },
    global,
  });

  it('cubre carga, error, vacío y listo con su fuente', () => {
    expect(montar('cargando').get('section').attributes('aria-busy')).toBe('true');
    expect(montar('error').get('[role="alert"]').text()).toContain('La fuente no respondió');
    expect(montar('vacio').text()).toContain('Sin datos.');
    const listo = montar('listo');
    expect(listo.text()).toContain('contenido');
    expect(listo.get('footer').text()).toBe('Fuente: Wikidata');
    expect(listo.get('section').attributes('aria-labelledby')).toBe('datos-titulo');
  });
});
