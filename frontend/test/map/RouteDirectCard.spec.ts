import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import RouteDirectCard from '../../app/features/map/components/results/RouteDirectCard.vue';
import { SEED_ROUTES } from '../fixtures/seedData';
import type { FlightRoute } from '../../app/shared/types/route';

const Tabs = defineComponent({
  props: {
    items: { type: Array<{ label: string; value: string; slot: string }>, required: true },
    modelValue: String,
  },
  emits: ['update:modelValue'],
  template: `
    <div>
      <button v-for="item in items" :key="item.value" @click="$emit('update:modelValue', item.value)">
        {{ item.label }}
      </button>
      <slot :name="items.find(item => item.value === modelValue)?.slot" />
    </div>`,
});

const puntualidad = {
  periodo: '2026-08', aerolinea: null,
  resultado: { otp15: 76, nivel: 'MEDIA' as const, tasaCancelacion: 4.25, demoraPromedioMin: 18.4 },
};
const route: FlightRoute = { ...SEED_ROUTES[0]!, puntualidad };

const SIN_TENDENCIA = { periodos: [], series: [{ aerolinea: null, puntos: [] }] };

/** `fetch` atiende el contexto del tramo; la tendencia tiene su propia respuesta. */
function mountCard(fetch: ReturnType<typeof vi.fn>, selectedRoute: FlightRoute = route, tendencia: unknown = SIN_TENDENCIA) {
  vi.stubGlobal('$fetch', (url: string, opciones: unknown) =>
    url === '/api/metricas/tendencia' ? Promise.resolve(tendencia) : fetch(url, opciones));
  const wrapper = mount(RouteDirectCard, {
    props: { route: selectedRoute },
    global: { stubs: { UTabs: Tabs, UPopover: { template: '<div><slot /><slot name="content" /></div>' }, UIcon: true, OtpBadge: true, UProgress: true, RouteAirlineRow: true } },
  });
  return { wrapper };
}

enableAutoUnmount(afterEach);

it('muestra el OTP-15 de la ruta y presenta la actividad ANAC en su propia pestaña', async () => {
  const fetch = vi.fn().mockResolvedValue({
    actividad: { periodo: '2026-08', despegues: 17, promedioDiario: 0.5, operadores: [{ nombre: 'Aerolíneas', despegues: 17 }] },
    indicadores: [],
  });
  const { wrapper } = mountCard(fetch);
  await flushPromises();

  expect(fetch).toHaveBeenCalledWith('/api/metricas/mapa/contexto', expect.objectContaining({
    query: { origenId: route.origen.id, destinoId: route.destino.id, periodo: '2026-08' },
  }));
  expect(wrapper.text()).toContain('Todas las aerolíneas');
  const actividad = wrapper.findAll('button').find(button => button.text() === 'Actividad ANAC')!;
  await actividad.trigger('click');
  expect(wrapper.text()).toContain('2026-08');
  expect(wrapper.text()).toContain('Despegues');
  expect(wrapper.text()).toContain('17');
  expect(wrapper.text()).not.toContain('Todas las aerolíneas');
  expect(wrapper.text()).not.toContain('EUROCONTROL');
});

it('muestra el aeropuerto y el período EUROCONTROL aunque el tramo no tenga OTP-15', async () => {
  const fetch = vi.fn().mockResolvedValue({
    actividad: { periodo: '2026-08', despegues: 17, promedioDiario: 0.5, operadores: [{ nombre: 'Aerolíneas', despegues: 17 }] },
    indicadores: [
      { aeropuerto: 'LEMD', desde: '2026-08-01', hasta: '2026-08-31', puntualidadLlegada: 83.5, nombre: 'Madrid', puntualidadSalida: 76.2, llegadasPorDia: 400, programacionOperada: 97 },
    ],
  });
  const { wrapper } = mountCard(fetch, {
    ...route,
    puntualidad: { ...puntualidad, resultado: { otp15: null, nivel: 'SIN_DATOS', tasaCancelacion: null, demoraPromedioMin: null } },
  });
  await flushPromises();

  expect(wrapper.text()).not.toContain('Puntualidad OTP-15');
  const actividad = wrapper.findAll('button').find(button => button.text() === 'Actividad ANAC')!;
  await actividad.trigger('click');
  expect(wrapper.text()).toContain('Despegues del tramo');

  const indicadores = wrapper.findAll('button').find(button => button.text() === 'EUROCONTROL')!;
  await indicadores.trigger('click');

  expect(wrapper.text()).toContain('Llegadas puntuales');
  expect(wrapper.text()).toContain('LEMD');
  expect(wrapper.text()).toContain('2026-08-01 al 2026-08-31');
  expect(wrapper.text()).toContain('84 %');
  expect(wrapper.text()).not.toContain('Despegues del tramo');
});

it('distingue un tramo con operaciones y sin OTP de un tramo sin datos', () => {
  const fetch = vi.fn().mockResolvedValue({ actividad: null, indicadores: [] });
  const { wrapper } = mountCard(fetch, {
    ...route,
    puntualidad: { ...puntualidad, resultado: { otp15: null, nivel: 'SIN_OTP', tasaCancelacion: null, demoraPromedioMin: null } },
  });
  expect(wrapper.text()).toContain('Sin datos de OTP');
});

it('al cambiar el período publicado vuelve a OTP-15 y descarta las respuestas externas anteriores', async () => {
  const anterior = Promise.withResolvers<{
    actividad: null;
    indicadores: { aeropuerto: string; desde: string; hasta: string; puntualidadLlegada: number }[];
  }>();
  const fetch = vi.fn()
    .mockResolvedValueOnce({ actividad: { periodo: '2026-08', despegues: 17, promedioDiario: 0.5, operadores: [{ nombre: 'Aerolíneas', despegues: 17 }] }, indicadores: [] })
    .mockReturnValueOnce(anterior.promise)
    .mockResolvedValueOnce({ actividad: null, indicadores: [] });
  const { wrapper } = mountCard(fetch);
  await flushPromises();

  const actividad = wrapper.findAll('button').find(button => button.text() === 'Actividad ANAC')!;
  await actividad.trigger('click');
  expect(wrapper.text()).toContain('Despegues del tramo');
  expect(wrapper.text()).not.toContain('Pasajeros');

  await wrapper.setProps({ route: { ...route, puntualidad: { ...puntualidad, periodo: '2026-09' } } });
  await wrapper.setProps({ route: { ...route, puntualidad: { ...puntualidad, periodo: '2026-10' } } });
  await flushPromises();
  anterior.resolve({
    actividad: null,
    indicadores: [{ aeropuerto: 'LEMD', desde: '2026-09-01', hasta: '2026-09-30', puntualidadLlegada: 84, nombre: 'Madrid', puntualidadSalida: null, llegadasPorDia: null, programacionOperada: null }],
  });
  await flushPromises();

  expect(wrapper.findAll('button').map(button => button.text())).toEqual(['Puntualidad OTP-15']);
  expect(wrapper.text()).toContain('Todas las aerolíneas');
});

it('muestra la cancelación y la demora promedio del tramo', async () => {
  const { wrapper } = mountCard(vi.fn().mockResolvedValue({ actividad: null, indicadores: [] }));
  await flushPromises();
  const metricas = wrapper.get('[data-testid="metricas-tramo"]').text();
  expect(metricas).toContain('Cancelación');
  expect(metricas).toContain('4,3 %');
  expect(metricas).toContain('18 min');
});

it('muestra la tendencia de doce meses del par cuando hay OTP publicado', async () => {
  const puntos = ['2026-07', '2026-08'].map((periodo, i) => ({
    periodo, vuelos: 100, otp15: 70 + i * 10, tasaCancelacion: null, demoraPromedioMin: null,
  }));
  const { wrapper } = mountCard(
    vi.fn().mockResolvedValue({ actividad: null, indicadores: [] }),
    route,
    { periodos: ['2026-07', '2026-08'], series: [{ aerolinea: null, puntos }] },
  );
  await flushPromises();
  const tendencia = wrapper.get('[data-testid="tendencia-tramo"]');
  expect(tendencia.text()).toContain('▲ 10 pts');
  expect(wrapper.get('[data-testid="grafico-tendencia"]').attributes('aria-label')).toContain('ago 26 80%');
});

it('sin meses publicados no muestra la tendencia', async () => {
  const { wrapper } = mountCard(vi.fn().mockResolvedValue({ actividad: null, indicadores: [] }));
  await flushPromises();
  expect(wrapper.find('[data-testid="tendencia-tramo"]').exists()).toBe(false);
});
