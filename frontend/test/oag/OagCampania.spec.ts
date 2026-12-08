import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import OagCampania from '../../app/features/oag/components/OagCampania.vue';

it('resume lo cubierto del mes y lo que queda de cuota', () => {
  const wrapper = mount(OagCampania, {
    props: {
      campania: { periodo: '2026-12', objetivo: 300, cargadas: 182, sinDatos: 14, llamadasRestantes: 340, quedaPorCargar: true },
    },
    global: { stubs: { UProgress: true } },
  });
  expect(wrapper.text()).toContain('182 de 300');
  expect(wrapper.text()).toContain('340');
  expect(wrapper.text()).toContain('tanda de 30 minutos');
});
