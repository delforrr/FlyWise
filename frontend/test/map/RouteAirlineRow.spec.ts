import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import RouteAirlineRow from '../../app/features/map/components/results/RouteAirlineRow.vue';
import RouteHubConnectionRow from '../../app/features/map/components/results/RouteHubConnectionRow.vue';
import { SEED_ROUTES } from '../fixtures/seedData';
import type { FlightRoute } from '../../app/shared/types/route';

const stubs = { UIcon: true, OtpBadge: true };

it('la fila de aerolínea muestra su cancelación y demora promedio', () => {
  const wrapper = mount(RouteAirlineRow, {
    props: {
      aerolinea: {
        codigoAerolinea: 'AR', nombreAerolinea: 'Operador',
        puntualidad: { otp15: 80, nivel: 'MEDIA', tasaCancelacion: 2, demoraPromedioMin: -3 },
      },
    },
    global: { stubs },
  });
  expect(wrapper.get('[data-testid="metricas-aerolinea"]').text()).toBe('Cancelación 2,0 % · Demora prom. 3 min antes');
});

it('la fila de aerolínea sin métricas no inventa valores', () => {
  const wrapper = mount(RouteAirlineRow, {
    props: { aerolinea: { codigoAerolinea: 'AR', nombreAerolinea: 'Operador' } },
    global: { stubs },
  });
  expect(wrapper.find('[data-testid="metricas-aerolinea"]').exists()).toBe(false);
});

it('la conexión del hub muestra cancelación y demora del tramo', () => {
  const base = SEED_ROUTES[0]!;
  const ruta: FlightRoute = {
    ...base,
    puntualidad: { ...base.puntualidad, resultado: { otp15: 90, nivel: 'ALTA', tasaCancelacion: 1.5, demoraPromedioMin: 7 } },
  };
  const wrapper = mount(RouteHubConnectionRow, { props: { ruta, hubId: ruta.origen.id }, global: { stubs } });
  const texto = wrapper.get('[data-testid="metricas-conexion"]').text();
  expect(texto).toContain('1,5 %');
  expect(texto).toContain('7 min');
});
