import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import PanelDestino from '../../app/features/destino/components/PanelDestino.vue';
import type { InformacionDestino } from '../../app/features/destino/types/destino';

enableAutoUnmount(afterEach);

const Collapsible = defineComponent({
  props: { open: Boolean },
  emits: ['update:open'],
  template: `<div><div data-testid="disparador" @click="$emit('update:open', !open)"><slot /></div><slot v-if="open" name="content" /></div>`,
});
const Alert = defineComponent({
  props: { title: String },
  template: '<div data-testid="aviso-viaje">{{ title }} <slot name="description" /></div>',
});
const Boton = defineComponent({ props: { label: String }, emits: ['click'], template: '<button @click="$emit(\'click\')">{{ label }}<slot /></button>' });

const INFORMACION: InformacionDestino = {
  aeropuerto: { iata: 'MAD', nombre: 'Barajas', ciudad: 'Madrid', pais: 'España' },
  aviso: {
    fuente: 'Gobierno de Canadá', nivel: 1, resumen: 'Extremar las precauciones',
    avisosRegionales: true, publicado: '2026-11-30T13:32:44-05:00', url: 'https://travel.gc.ca/destinations/spain',
  },
  guia: {
    fuente: 'Wikivoyage', licencia: 'CC BY-SA 4.0', idioma: 'es', titulo: 'Madrid', url: 'https://es.wikivoyage.org/wiki/Madrid',
    ver: [{ nombre: 'Museo del Prado', descripcion: 'Pinacoteca.', url: 'https://museodelprado.es' }],
    hacer: [],
  },
  errores: [],
};

function montar(fetch: ReturnType<typeof vi.fn>, iata = 'MAD') {
  vi.stubGlobal('$fetch', fetch);
  return mount(PanelDestino, {
    props: { iata },
    global: { stubs: { UCollapsible: Collapsible, UAlert: Alert, UButton: Boton, UIcon: true } },
  });
}

it('no consulta nada hasta que se abre el panel', async () => {
  const fetch = vi.fn().mockResolvedValue(INFORMACION);
  const wrapper = montar(fetch);
  await flushPromises();
  expect(fetch).not.toHaveBeenCalled();

  await wrapper.get('[data-testid="disparador"]').trigger('click');
  await flushPromises();
  expect(fetch).toHaveBeenCalledWith('/api/destinos/MAD', expect.anything());
  const texto = wrapper.text();
  expect(texto).toContain('Aviso de viaje · España: Extremar las precauciones');
  expect(texto).toContain('Hay avisos para algunas regiones');
  expect(texto).toContain('Qué ver');
  expect(texto).not.toContain('Qué hacer');
  expect(wrapper.get('a[href="https://museodelprado.es"]').attributes('rel')).toContain('noopener');
  expect(texto).toContain('CC BY-SA 4.0');
});

it('informa la fuente caída sin ocultar la otra', async () => {
  const wrapper = montar(vi.fn().mockResolvedValue({ ...INFORMACION, aviso: null, errores: ['aviso'] }));
  await wrapper.get('[data-testid="disparador"]').trigger('click');
  await flushPromises();
  expect(wrapper.text()).toContain('El aviso de viaje no está disponible');
  expect(wrapper.text()).toContain('Museo del Prado');
});

it('sin guía lo dice y avisa cuando la guía está en inglés', async () => {
  const sinGuia = montar(vi.fn().mockResolvedValue({ ...INFORMACION, guia: null }));
  await sinGuia.get('[data-testid="disparador"]').trigger('click');
  await flushPromises();
  expect(sinGuia.text()).toContain('No encontramos una guía de viaje para Madrid');

  const enIngles = montar(vi.fn().mockResolvedValue({ ...INFORMACION, guia: { ...INFORMACION.guia!, idioma: 'en' } }));
  await enIngles.get('[data-testid="disparador"]').trigger('click');
  await flushPromises();
  expect(enIngles.text()).toContain('en inglés');
});

it('ante un error permite reintentar y al cambiar de destino vuelve a consultar', async () => {
  const fetch = vi.fn().mockRejectedValueOnce(new Error('caída')).mockResolvedValue(INFORMACION);
  const wrapper = montar(fetch);
  await wrapper.get('[data-testid="disparador"]').trigger('click');
  await flushPromises();
  expect(wrapper.get('[role="alert"]').text()).toContain('No se pudo consultar');

  await wrapper.findAll('button').find((b) => b.text() === 'Reintentar')!.trigger('click');
  await flushPromises();
  expect(wrapper.text()).toContain('Museo del Prado');

  await wrapper.setProps({ iata: 'BCN' });
  await flushPromises();
  expect(fetch).toHaveBeenLastCalledWith('/api/destinos/BCN', expect.anything());
});
