import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { createSSRApp, h, nextTick } from 'vue';
import { renderToString } from 'vue/server-renderer';
import ResumenPuntualidadMapa from '../../app/features/map/components/ResumenPuntualidadMapa.vue';
import LeyendaNiveles from '../../app/features/map/components/indicators/LeyendaNiveles.vue';
import { useFiltroPuntualidad } from '../../app/features/map/composables/useFiltroPuntualidad';
import { mapRutaMapa } from '../../app/shared/utils/rutaMapa';
import { resumirNiveles } from '../../app/shared/utils/nivelOtp';
import type { NivelOtp } from '../../app/shared/types/route';
import { rutaMapaFixture } from '../fixtures/lecturaMapa';

const UButton = {
  props: ['label', 'ariaLabel'], emits: ['click'],
  template: '<button :aria-label="ariaLabel" @click="$emit(\'click\')">{{ label }}</button>',
};
const stubs = { UButton, UIcon: true, OtpBadge: { props: ['nivel'], template: '<span>{{ nivel }}</span>' } };

const rutas = (...niveles: [number | null, NivelOtp][]) =>
  niveles.map(([otp15, nivel], i) => mapRutaMapa(rutaMapaFixture(`o${i}`, `d${i}`, { otp15, nivel })));

/** Monta y espera al render posterior a onMounted, como en el cliente. */
async function montar(props: { rutas?: ReturnType<typeof rutas>; cargando?: boolean; error?: string | null } = {}) {
  const wrapper = mount(ResumenPuntualidadMapa, {
    props: { rutas: [], cargando: false, error: null, ...props },
    global: { stubs },
  });
  await nextTick();
  return wrapper;
}

function opcionesConPublicados(publicados: string[]) {
  const estado = useFiltroPuntualidad();
  estado.opciones.value = { periodoInicial: publicados[0] ?? null, periodos: ['2026-10', '2026-09', '2026-08'], publicados, aerolineas: [] };
  return estado;
}

describe('resumirNiveles', () => {
  it('agrupa sin OTP con sin datos y cuenta 0 % como baja sin reclasificar', async () => {
    expect(resumirNiveles(['ALTA', 'BAJA', 'BAJA', 'SIN_OTP', 'SIN_DATOS', 'MEDIA']))
      .toEqual({ ALTA: 1, MEDIA: 1, BAJA: 2, SIN_DATOS: 2 });
  });
});

describe('ResumenPuntualidadMapa', () => {
  it('titula con el último mes publicado y cuenta 0 % como baja y la ausencia en gris rayado', async () => {
    const { periodoVigente } = opcionesConPublicados(['2026-09']);
    periodoVigente.value = '2026-09';
    const wrapper = await montar({ rutas: rutas([0, 'BAJA'], [91, 'ALTA'], [null, 'SIN_DATOS'], [null, 'SIN_OTP']) });

    expect(wrapper.get('h2').text()).toBe('Septiembre de 2026');
    expect(wrapper.text()).toContain('Último mes publicado');
    const filas = Object.fromEntries(wrapper.findAll('dl > div').map((fila) => [fila.get('dt').text(), fila.get('dd').text()]));
    expect(filas).toEqual({ Alta: '1', Media: '0', Baja: '1', 'Sin datos': '2' });

    const segmentos = wrapper.get('[data-testid="barra-niveles"]').findAll('span');
    expect(segmentos.map((s) => s.attributes('style'))).toEqual([
      expect.stringContaining('width: 25%'), expect.stringContaining('width: 25%'), expect.stringContaining('width: 50%'),
    ]);
    expect(segmentos[1]!.attributes('style')).toContain('rgb(239 68 68)');
    expect(segmentos[2]!.classes()).toContain('otp-sin-datos');
    expect(wrapper.text()).toContain('4 conexiones entre 8 aeropuertos');
    expect(wrapper.text()).not.toContain('gris');
  });

  it('respeta una fecha cuyo mes no está publicado y ofrece volver al último publicado', async () => {
    const { filtro, periodoVigente } = opcionesConPublicados(['2026-09']);
    filtro.value = { fecha: '2026-10-05', aerolineaId: '', riesgoMaximo: 100 };
    periodoVigente.value = '2026-10';
    const wrapper = await montar({ rutas: rutas([null, 'SIN_DATOS']) });

    expect(wrapper.get('h2').text()).toBe('Octubre de 2026');
    expect(wrapper.text()).toContain('Para el viaje del 05/10/2026');
    expect(wrapper.text()).toContain('Octubre de 2026 no tiene puntualidad publicada para estas conexiones. Se ven en gris.');
    await wrapper.findAll('button').find((b) => b.text() === 'Ver último mes publicado')!.trigger('click');
    expect(filtro.value.fecha).toBe('');
  });

  it('explica la ausencia total de publicaciones sin mencionar procesos de carga', async () => {
    opcionesConPublicados([]);
    const wrapper = await montar({ rutas: rutas([null, 'SIN_DATOS']) });

    expect(wrapper.get('h2').text()).toBe('Sin puntualidad publicada');
    expect(wrapper.text()).toContain('Todavía no hay puntualidad publicada.');
    expect(wrapper.text()).not.toMatch(/carga|ingesta|actualiz|ETL|reintent/i);
    expect(wrapper.text()).not.toContain('Ver último mes publicado');
  });

  it('mantiene la lectura anterior visible mientras llega la nueva', async () => {
    opcionesConPublicados(['2026-09']);
    const wrapper = await montar({ rutas: rutas([90, 'ALTA']), cargando: true });

    expect(wrapper.get('[data-testid="barra-niveles"]').classes()).toContain('opacity-60');
    expect(wrapper.text()).not.toContain('Cargando conexiones');
  });

  it('titula con el mes a la vista mientras llega o falla el mes elegido', async () => {
    const { filtro, periodoVigente } = opcionesConPublicados(['2026-09', '2026-08']);
    periodoVigente.value = '2026-09';
    filtro.value = { fecha: '2026-08-10', aerolineaId: '', riesgoMaximo: 100 };
    const cargando = await montar({ rutas: rutas([90, 'ALTA']), cargando: true });
    expect(cargando.get('h2').text()).toBe('Septiembre de 2026');
    expect(cargando.text()).toContain('Cargando los datos para el 10/08/2026…');

    const fallido = await montar({ rutas: rutas([90, 'ALTA']), error: 'No se pudieron cargar las conexiones. Intentá de nuevo.' });
    expect(fallido.get('h2').text()).toBe('Septiembre de 2026');
    expect(fallido.text()).toContain('No se pudo cargar los datos para el 10/08/2026');
    expect(fallido.text()).not.toContain('Para el viaje');
  });

  it('avisa cuando un mes publicado no tiene resultados para el filtro actual', async () => {
    const { filtro, periodoVigente } = opcionesConPublicados(['2026-09']);
    periodoVigente.value = '2026-09';
    filtro.value = { fecha: '', aerolineaId: 'otra', riesgoMaximo: 100 };
    const wrapper = await montar({ rutas: rutas([null, 'SIN_DATOS'], [null, 'SIN_OTP']) });
    expect(wrapper.text()).toContain('Septiembre de 2026 no tiene puntualidad publicada para estas conexiones.');
    expect(wrapper.text()).not.toContain('Ver último mes publicado');
  });

  it('indica el riesgo máximo cuando el filtro de riesgo está activo', async () => {
    const { filtro, periodoVigente } = opcionesConPublicados(['2026-09']);
    periodoVigente.value = '2026-09';
    filtro.value = { fecha: '', aerolineaId: '', riesgoMaximo: 30 };
    const wrapper = await montar({ rutas: rutas([90, 'ALTA']) });
    expect(wrapper.text()).toContain('Riesgo de retraso menor a 30 %');
    filtro.value = { ...filtro.value, riesgoMaximo: 100 };
    await nextTick();
    expect(wrapper.text()).not.toContain('Riesgo de retraso');
  });

  it('en SSR muestra la carga en lugar de un vacío antes de la primera lectura', async () => {
    opcionesConPublicados(['2026-09']);
    const app = createSSRApp({ render: () => h(ResumenPuntualidadMapa, { rutas: [], cargando: false, error: null }) });
    for (const [nombre, stub] of Object.entries(stubs)) app.component(nombre, stub === true ? { render: () => null } : stub);
    const html = await renderToString(app);
    expect(html).toContain('Cargando conexiones');
    expect(html).not.toContain('No hay conexiones');
    expect((await montar()).text()).toContain('No hay conexiones para estos filtros.');
  });

  it('en móvil el detalle se despliega con un botón accesible', async () => {
    opcionesConPublicados(['2026-09']);
    const wrapper = await montar({ rutas: rutas([90, 'ALTA']) });
    const detalle = wrapper.get('#resumen-puntualidad-detalle');
    expect(detalle.classes()).toEqual(expect.arrayContaining(['hidden', 'md:block']));

    await wrapper.get('button[aria-label="Ver detalle"]').trigger('click');
    expect(detalle.classes()).toContain('block');
    expect(detalle.classes()).not.toContain('hidden');
  });
});

describe('LeyendaNiveles', () => {
  it('distingue 0 % (baja) de la ausencia de datos', async () => {
    const texto = mount(LeyendaNiveles, { global: { stubs } }).text();
    expect(texto).toContain('BAJA');
    expect(texto).toContain('Baja puntualidad, incluye 0 %');
    expect(texto).toContain('SIN_DATOS');
    expect(texto).toContain('Sin vuelos medibles publicados en el mes');
  });
});
