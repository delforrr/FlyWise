import { mount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import EtlMetricasSistema from '~/features/etl/components/EtlMetricasSistema.vue';
import type { EstadisticasSistema } from '~/features/etl/types/monitoreo';

const estadisticas: EstadisticasSistema = {
  generadoEn: '2026-12-11T00:00:00Z',
  totales: { vuelos: 1200, rutas: 30, rutasConMetricaOtp: 12, aeropuertos: 5, aerolineas: 3, paises: 2, metricasRuta: 40 },
  almacenamiento: { baseBytes: 3 * 1024 ** 3, tablas: [{ tabla: 'vuelos', bytes: 2 * 1024 ** 3, filasEstimadas: 1200 }] },
  fuentes: [],
  latencias: [],
};
const pasar = { template: '<div><slot /><slot name="body" /></div>' };
const montar = (valor: EstadisticasSistema) => mount(EtlMetricasSistema, {
  props: { estadisticas: valor, cargando: false, error: null },
  global: { stubs: { UCard: pasar, UAccordion: pasar, UTable: true, UButton: true, UEmpty: true, UAlert: true, UProgress: true } },
});

it('muestra el espacio de la base y de sus tablas más pesadas (RF-06.2)', () => {
  const texto = montar(estadisticas).text();
  expect(texto).toContain('Espacio en disco');
  expect(texto).toContain('3\u00a0GB');
  expect(texto).toMatch(/vuelos\s*2\u00a0GB · ~1\.200 filas/);
});

it('omite el espacio en disco si el backend no lo informa', () => {
  expect(montar({ ...estadisticas, almacenamiento: null }).text()).not.toContain('Espacio en disco');
});
