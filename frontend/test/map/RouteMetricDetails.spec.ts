import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import RouteTooltipContent from '../../app/features/map/components/tooltips/RouteTooltipContent.vue';
import { SEED_ROUTES } from '../fixtures/seedData';

describe('Detalle de puntualidad de un arco', () => {
  it('muestra solo el porcentaje y el período', () => {
    const route = SEED_ROUTES[0]!;
    const wrapper = mount(RouteTooltipContent, {
      props: {
        route: {
          ...route,
          puntualidad: {
            periodo: '2026-08', aerolinea: { id: 'ar', nombre: 'Operador filtrado' },
            resultado: { otp15: 0, nivel: 'BAJA', tasaCancelacion: null, demoraPromedioMin: null },
          },
        },
      },
      global: { stubs: { UIcon: true, OtpBadge: { props: ['nivel', 'otp15'], template: '<span>{{ nivel }} {{ otp15 }} %</span>' } } },
    });
    try {
      expect(wrapper.text()).toContain('BAJA 0 %');
      expect(wrapper.text()).toContain('2026-08 · Operador filtrado');
      expect(wrapper.text()).toContain('2026-08');
      expect(wrapper.text()).not.toContain('Muestra OTP-15');
      expect(wrapper.text()).not.toContain('Fuentes');
      expect(wrapper.text()).not.toContain('Último cálculo');
      expect(wrapper.text()).not.toContain('Actualización pendiente');
    } finally {
      wrapper.unmount();
    }
  });
});
