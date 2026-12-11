import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import BloqueFicha from '../../app/features/turismo/components/BloqueFicha.vue';
import LlegadasDestino from '../../app/features/turismo/components/LlegadasDestino.vue';
import IntroduccionDestino from '../../app/features/turismo/components/IntroduccionDestino.vue';
import PortadaDestino from '../../app/features/turismo/components/PortadaDestino.vue';
import { usePreviaDestino } from '../../app/features/turismo/composables/usePreviaDestino';
import SeccionGuia from '../../app/features/turismo/components/SeccionGuia.vue';
import { ciudadIndice, fichaFixture, listado, llegada } from './fixtures';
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
  // El popover se monta cerrado: solo su disparador.
  const globalPortada = { stubs: { ...stubsUi, MiniMapaUbicacion: true, UPopover: { template: '<div><slot /></div>' }, ClientOnly: { template: '<div><slot /></div>' } } };

  it('muestra nombre, país en español con bandera y la atribución de la foto', () => {
    const wrapper = mount(PortadaDestino, { props: { ficha: fichaFixture(), iata: 'EZE' }, global: globalPortada });
    expect(wrapper.get('h1').text()).toBe('Buenos Aires');
    expect(wrapper.text()).toContain('Argentina');
    expect(wrapper.find('u-icon-stub[name="i-flagpack-ar"]').exists()).toBe(true);
    expect(wrapper.get('a[href="https://commons.wikimedia.org/wiki/File:X.jpg"]').text()).toBe('Pablo Dodda');
    expect(wrapper.get('a[rel~="license"]').attributes('href')).toBe('https://creativecommons.org/licenses/by/2.0');
    expect(wrapper.get('[aria-label="Aeropuertos de la ciudad"]').text()).toContain('AEP');
  });

  it('adelanta el tiempo de ahora y enlaza al bloque de clima; sin clima no lo muestra', () => {
    const wrapper = mount(PortadaDestino, { props: { ficha: fichaFixture(), iata: 'EZE' }, global: globalPortada });
    expect(wrapper.get('a[href="#clima"]').text()).toMatch(/27° · \S/);
    const sinClima = mount(PortadaDestino, { props: { ficha: fichaFixture({ clima: null }), iata: 'EZE' }, global: globalPortada });
    expect(sinClima.find('a[href="#clima"]').exists()).toBe(false);
  });

  it('con foto, el mapa queda detrás de «Ver ubicación» y no tapa la portada', () => {
    const wrapper = mount(PortadaDestino, { props: { ficha: fichaFixture(), iata: 'EZE' }, global: globalPortada });
    expect(wrapper.get('button').text()).toBe('Ver ubicación');
    expect(wrapper.find('mini-mapa-ubicacion-stub').exists()).toBe(false);
  });

  it('el acercamiento de la portada arranca cuando hay una foto en pantalla', async () => {
    const wrapper = mount(PortadaDestino, { props: { ficha: fichaFixture(), iata: 'EZE' }, global: globalPortada });
    expect(wrapper.get('.portada__capa').classes()).not.toContain('is-animada');
    await wrapper.get('img').trigger('load');
    expect(wrapper.get('.portada__capa').classes()).toContain('is-animada');
  });

  it('un banner panorámico usa una portada baja para no verse borroso', () => {
    // El fixture es un banner de 1600×229 (7:1).
    const wrapper = mount(PortadaDestino, { props: { ficha: fichaFixture(), iata: 'EZE' }, global: globalPortada });
    expect(wrapper.get('header').classes()).toContain('h-56');
  });

  it('mientras carga usa la previa de la tarjeta, o anuncia el destino si no la hay', () => {
    expect(mount(PortadaDestino, { props: { ficha: null, iata: 'EZE' }, global: globalPortada })
      .get('[role="status"]').text()).toContain('Cargando el destino EZE');
    usePreviaDestino().recordar(ciudadIndice('EZE', 'Buenos Aires', { nombreEs: 'Buenos Aires', foto: fichaFixture().portada }));
    const conPrevia = mount(PortadaDestino, { props: { ficha: null, iata: 'EZE' }, global: globalPortada });
    expect(conPrevia.get('h1').text()).toBe('Buenos Aires');
    expect(conPrevia.get('img').attributes('src')).toBe('https://upload.wikimedia.org/x.jpg');
    // La previa de otra ciudad no se usa.
    expect(mount(PortadaDestino, { props: { ficha: null, iata: 'MAD' }, global: globalPortada }).find('h1').exists()).toBe(false);
  });

  it('sin foto, el mapa de ubicación ocupa el fondo', () => {
    const wrapper = mount(PortadaDestino, { props: { ficha: fichaFixture({ portada: null }), iata: 'EZE' }, global: globalPortada });
    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.find('mini-mapa-ubicacion-stub').attributes('zoom')).toBe('5');
  });
});

describe('IntroduccionDestino', () => {
  const introduccion = (texto: string, idioma: 'es' | 'en' = 'es') => {
    const base = fichaFixture();
    return fichaFixture({ guia: { ...base.guia!, idioma, introduccion: texto } });
  };

  it('destaca la primera oración y aclara cuando la guía está en inglés', () => {
    const wrapper = mount(IntroduccionDestino, { props: { ficha: introduccion('Capital of Argentina. It sits on the river.', 'en') }, global });
    expect(wrapper.text()).toContain('el contenido está en inglés');
    const [destacado, resto] = wrapper.findAll('[lang="en"] > p:not([lang])');
    expect(destacado.text()).toBe('Capital of Argentina.');
    expect(resto.text()).toBe('It sits on the river.');
    expect(wrapper.get('footer a').attributes('href')).toBe(fichaFixture().guia!.url);
  });

  it('un texto largo se recorta y «Leer más» lo despliega', async () => {
    const wrapper = mount(IntroduccionDestino, { props: { ficha: introduccion(`Ciudad grande. ${'Tiene mucho para ver. '.repeat(30)}`) }, global });
    expect(wrapper.get('#resumen-texto').classes()).toContain('line-clamp-4');
    await wrapper.get('button[aria-controls="resumen-texto"]').trigger('click');
    expect(wrapper.get('#resumen-texto').classes()).not.toContain('line-clamp-4');
  });

  it('sin guía lo dice, y mientras carga muestra el esqueleto', () => {
    expect(mount(IntroduccionDestino, { props: { ficha: fichaFixture({ guia: null }) }, global }).text())
      .toContain('todavía no tiene guía de viaje');
    expect(mount(IntroduccionDestino, { props: { ficha: null }, global }).find('[role="status"]').exists()).toBe(true);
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
