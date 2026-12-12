import { afterEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { reactive } from 'vue';
import BloqueFicha from '../../app/features/turismo/components/BloqueFicha.vue';
import DatosPracticosDestino from '../../app/features/turismo/components/DatosPracticosDestino.vue';
import EventosDestino from '../../app/features/turismo/components/EventosDestino.vue';
import ClimaDestino from '../../app/features/turismo/components/ClimaDestino.vue';
import GraficoClimaMensual from '../../app/features/turismo/components/GraficoClimaMensual.vue';
import GaleriaDestino from '../../app/features/turismo/components/GaleriaDestino.vue';
import IntroduccionDestino from '../../app/features/turismo/components/IntroduccionDestino.vue';
import IndiceFicha from '../../app/features/turismo/components/IndiceFicha.vue';
import LlegadasDestino from '../../app/features/turismo/components/LlegadasDestino.vue';
import PortadaDestino from '../../app/features/turismo/components/PortadaDestino.vue';
import SeccionGuia from '../../app/features/turismo/components/SeccionGuia.vue';
import CreditosFotos from '../../app/features/turismo/components/CreditosFotos.vue';
import MosaicoDestinos from '../../app/features/turismo/components/MosaicoDestinos.vue';
import TarjetaCiudad from '../../app/features/turismo/components/TarjetaCiudad.vue';
import PaginaDestino from '../../app/pages/destinos/[iata].vue';
import PaginaIndice from '../../app/pages/destinos/index.vue';
import { ciudadIndice, fichaFixture, itinerarioFixture, preciosFixture } from './fixtures';
import { stubsUi } from './stubs';

const global = {
  stubs: { ...stubsUi, MapaAtracciones: true, MiniMapaUbicacion: true },
  components: { ClimaDestino, GraficoClimaMensual, GaleriaDestino, IntroduccionDestino, BloqueFicha, DatosPracticosDestino, EventosDestino, IndiceFicha, LlegadasDestino, PortadaDestino, SeccionGuia, TarjetaCiudad, MosaicoDestinos, CreditosFotos },
};
const ruta = reactive({ params: { iata: 'eze' } as Record<string, string>, query: {} as Record<string, unknown> });

/** Itinerario y precios se piden aparte: responden su fixture y el resto lo atiende `fetcher`. */
function preparar(
  fetcher: ReturnType<typeof vi.fn>,
  itinerario: () => Promise<unknown> = () => Promise.resolve(itinerarioFixture()),
  precios: (url: string, opciones?: unknown) => Promise<unknown> = () => Promise.resolve(preciosFixture()),
) {
  vi.stubGlobal('$fetch', (url: string, opciones?: unknown) => {
    if (url.endsWith('/itinerario')) return itinerario();
    if (url.endsWith('/precios')) return precios(url, opciones);
    return fetcher(url, opciones);
  });
  vi.stubGlobal('useRoute', () => ruta);
  vi.stubGlobal('definePageMeta', vi.fn());
  vi.stubGlobal('useSeoMeta', vi.fn());
}

enableAutoUnmount(afterEach);
afterEach(() => {
  ruta.params = { iata: 'eze' };
  ruta.query = {};
});

describe('página de destino', () => {
  it('arma la ficha con su índice y deja en error solo el bloque cuya fuente falló', async () => {
    const fetcher = vi.fn().mockResolvedValue(fichaFixture({ eventos: null, errores: ['eventos'] }));
    preparar(fetcher);
    ruta.query = { origen: 'mia' };
    const wrapper = mount(PaginaDestino, { global });
    await flushPromises();
    expect(fetcher).toHaveBeenCalledWith('/api/destinos/EZE', expect.objectContaining({ query: { origen: 'MIA' } }));
    expect(wrapper.get('nav[aria-label="Secciones del destino"]').findAll('a').map(a => a.attributes('href'))).toEqual([
      '#resumen', '#clima', '#mapa', '#itinerario', '#seccion-ver', '#seccion-seguridad', '#datos', '#eventos', '#llegar', '#precios',
    ]);
    expect(wrapper.get('#itinerario').text()).toContain('Día 1');
    expect(wrapper.get('#itinerario footer').text()).toContain('(en inglés)');
    expect(wrapper.get('#eventos [role="alert"]').text()).toContain('La fuente no respondió');
    expect(wrapper.get('#datos').text()).toContain('peso argentino (ARS)');
    expect(wrapper.get('#seccion-ver').text()).toContain('Cabildo');
    expect(wrapper.get('#seccion-ver footer').text()).toContain('CC BY-SA 4.0');
    expect(wrapper.get('#llegar').text()).toContain('MIA → EZE');
  });

  it('si el itinerario falla, solo ese bloque queda en error y se puede reintentar', async () => {
    const itinerario = vi.fn().mockRejectedValueOnce({ statusCode: 503 }).mockResolvedValue(itinerarioFixture());
    preparar(vi.fn().mockResolvedValue(fichaFixture()), itinerario);
    const wrapper = mount(PaginaDestino, { global });
    await flushPromises();
    expect(wrapper.get('#itinerario [role="alert"]').text()).toContain('la guía no respondió');
    expect(wrapper.get('#seccion-ver').text()).toContain('Cabildo');
    await wrapper.get('#itinerario button').trigger('click');
    await flushPromises();
    expect(itinerario).toHaveBeenCalledTimes(2);
    expect(wrapper.get('#itinerario').text()).toContain('Casa Rosada');
  });

  it('cotiza desde el origen de la ficha y deja cambiarlo; sin token lo informa', async () => {
    const precios = vi.fn((_url: string, opciones?: unknown) => {
      const origen = (opciones as { query: { origen?: string } }).query.origen;
      return Promise.resolve(preciosFixture({ origen: origen ?? 'EZE', precios: origen === 'COR' ? [] : preciosFixture().precios }));
    });
    preparar(vi.fn().mockResolvedValue(fichaFixture()), undefined, precios);
    ruta.query = { origen: 'mia' };
    const wrapper = mount(PaginaDestino, { global });
    await flushPromises();
    expect(precios).toHaveBeenCalledWith('/api/destinos/EZE/precios', expect.objectContaining({ query: { origen: 'MIA' } }));
    expect(wrapper.get('#precios').text()).toContain('Avianca (AV)');
    expect(wrapper.get('#precios footer').text()).toContain('No es una oferta');

    await wrapper.get('#precios input').setValue('cor');
    await wrapper.get('#precios form').trigger('submit');
    await flushPromises();
    expect(precios).toHaveBeenLastCalledWith('/api/destinos/EZE/precios', expect.objectContaining({ query: { origen: 'COR' } }));
    expect(wrapper.get('#precios').text()).toContain('no tiene precios recientes de COR');
  });

  it('sin token del proveedor el bloque de precios lo informa en vez de fallar', async () => {
    preparar(vi.fn().mockResolvedValue(fichaFixture()), undefined, () => Promise.resolve(preciosFixture({ configurado: false, precios: [] })));
    const wrapper = mount(PaginaDestino, { global });
    await flushPromises();
    expect(wrapper.get('#precios').text()).toContain('no está configurada');
    expect(wrapper.find('#precios input').exists()).toBe(false);
  });

  it('un código inexistente muestra el motivo sin ofrecer reintentar', async () => {
    preparar(vi.fn().mockRejectedValue({ statusCode: 404 }));
    ruta.params = { iata: 'qqq' };
    const wrapper = mount(PaginaDestino, { global });
    await flushPromises();
    expect(wrapper.get('h2').text()).toBe('No se pudo abrir QQQ');
    expect(wrapper.text()).toContain('No encontramos un aeropuerto');
    expect(wrapper.text()).not.toContain('Reintentar');
    expect(wrapper.get('a[href="/destinos"]').text()).toBe('Ver destinos');
  });

  it('mientras carga cada bloque anuncia su carga', () => {
    preparar(vi.fn().mockReturnValue(new Promise(() => {})));
    const wrapper = mount(PaginaDestino, { global });
    expect(wrapper.get('#datos').attributes('aria-busy')).toBe('true');
    expect(wrapper.get('#llegar').attributes('aria-busy')).toBe('true');
  });
});

describe('índice de destinos', () => {
  it('lista las ciudades destacadas y busca por ciudad o IATA', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn((url: string) => Promise.resolve(url === '/api/destinos/destacados'
      ? [ciudadIndice('EZE', 'Buenos Aires', { foto: fichaFixture().portada })]
      : [ciudadIndice('MAD', 'Madrid')]));
    preparar(fetcher);
    const wrapper = mount(PaginaIndice, { global });
    await flushPromises();
    expect(wrapper.get('a[href="/destinos/EZE"]').text()).toContain('Buenos Aires');
    // Las tarjetas son enlaces: la atribución de cada foto va en los créditos.
    expect(wrapper.get('a[href="https://commons.wikimedia.org/wiki/File:X.jpg"]').text()).toBe('Pablo Dodda');
    await wrapper.get('input').setValue('mad');
    await vi.advanceTimersByTimeAsync(300);
    await flushPromises();
    expect(fetcher).toHaveBeenCalledWith('/api/destinos', expect.objectContaining({ query: { q: 'mad' } }));
    expect(wrapper.get('a[href="/destinos/MAD"]').text()).toContain('Madrid');
    vi.useRealTimers();
  });
});
