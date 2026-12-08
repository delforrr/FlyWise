import RouteMetricDetails from '../../app/features/map/components/results/RouteMetricDetails.vue';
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

describe('Datos de un mes anterior', () => {
  const puntualidad = {
    periodo: '2026-11' as const,
    aerolinea: null,
    resultado: { otp15: 80, nivel: 'MEDIA' as const, tasaCancelacion: 1, demoraPromedioMin: 4 },
  };

  it('dice de qué mes son los datos cuando no son del pedido', () => {
    const wrapper = mount(RouteMetricDetails, { props: { puntualidad: { ...puntualidad, datosDe: '2026-09' as const } } });
    expect(wrapper.get('[data-testid="datos-de-otro-mes"]').text()).toMatch(/Datos de septiembre/i);
  });

  it('sin respaldo no agrega nada', () => {
    const wrapper = mount(RouteMetricDetails, { props: { puntualidad } });
    expect(wrapper.find('[data-testid="datos-de-otro-mes"]').exists()).toBe(false);
  });
});
