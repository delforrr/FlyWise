import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import EtlPuestaEnMarcha from '~/features/etl/components/EtlPuestaEnMarcha.vue';

const montar = (aeropuertos: number) => mount(EtlPuestaEnMarcha, {
  props: { totales: { paises: 249, aeropuertos, aerolineas: 10, rutas: 5, vuelos: 0, rutasConMetricaOtp: 0, metricasRuta: 0 } },
  global: { stubs: {
    UCard: { template: '<div><slot /></div>' }, UIcon: true,
    UButton: { props: ['disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>' },
  } },
});

it('señala el primer catálogo sin datos', () => {
  expect(montar(0).get('[aria-current="step"]').text()).toContain('2. Aeropuertos');
});

it('desaparece cuando todos los catálogos tienen datos', () => {
  expect(montar(100).text()).toBe('');
});

it('solo deja iniciar el paso que sigue', async () => {
  const wrapper = montar(0);
  const botones = wrapper.findAll('button').filter(b => b.text() === 'Iniciar');
  expect(botones).toHaveLength(1);
  expect(botones[0]!.attributes('disabled')).toBeUndefined();
  await botones[0]!.trigger('click');
  expect(wrapper.emitted('iniciar')).toEqual([['aeropuertos']]);
});
