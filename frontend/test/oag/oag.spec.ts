import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createOagService } from '../../app/features/oag/services/oagService';

import { carga, estadoFuente, stubsPanel } from '../fixtures/fuente';

const fetcher = vi.hoisted(() => vi.fn());
vi.mock('../../app/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => fetcher }));

const { default: OagPanel } = await import('../../app/features/oag/components/OagPanel.vue');
const estadoOk = estadoFuente({ credencial: true, esperaCuotaMs: 0 });
const fallida = carga({ estado: 'failed', periodo: '2026-10', alcance: 'EZE → MAD', filasProcesadas: 3, filasDescartadas: 1, mensajeError: 'OAG respondió HTTP 429', reintentable: true, vigente: false });

const consumo = { periodo: '2026-12', usadas: 212, limite: 1000, restantes: 788, renuevaEn: '2027-01-01T00:00:00.000Z' };
const tramo = (origenCodigo: string, estado: string, paginas: number, paginasEsperadas: number | null) => ({
  origenId: origenCodigo, destinoId: 'cor', origenCodigo, destinoCodigo: 'COR', estado, paginas, paginasEsperadas,
  filas: paginas * 10, filasEsperadas: null, descartadas: 0, hasta: null,
});
const sinCarga = { consumo, carga: null, progreso: null, aerolineas: [], estimacion: null };

/** Responde las lecturas del panel; `escritura` atiende los POST. */
function responder(
  estado = estadoOk, cargas = [fallida], escritura: () => unknown = () => ({ ejecucionId: 'e2' }), progreso: unknown = sinCarga,
) {
  fetcher.mockImplementation(async (path: string, op?: { method?: string; body?: { usadas: number } }) => {
    if (op?.method === 'PATCH') return { ...consumo, usadas: op.body!.usadas, restantes: 1000 - op.body!.usadas };
    if (op?.method === 'POST') return escritura();
    if (path.endsWith('/progreso')) return progreso;
    if (path.endsWith('/campania'))
      return { periodo: '2026-11', objetivo: 300, cargadas: 0, sinDatos: 0, llamadasRestantes: 788, quedaPorCargar: true };
    if (path.endsWith('/estado')) return estado;
    if (path.endsWith('/puntualidad')) return { datos: [], total: 0, pagina: 1, limite: 20 };
    return path.endsWith('/ejecuciones') ? cargas : [];
  });
}

function montar() {
  return mount(OagPanel, { global: { stubs: {
    ...stubsPanel,
    UButton: { props: ['disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>' },
    UFormField: { template: '<div><slot /></div>' },
    UInput: true, UProgress: true, UTable: true, UPagination: true, SelectorAeropuerto: true, SelectorCatalogo: true,
    UEmpty: { props: ['title'], template: '<p>{{ title }}</p>' },
  } } });
}
const boton = (panel: ReturnType<typeof montar>, texto: string) => panel.findAll('button').find((b) => b.text() === texto)!;

describe('servicio OAG', () => {
  it('usa los endpoints de administración existentes', async () => {
    const request = vi.fn().mockResolvedValue({});
    const servicio = createOagService(request);
    await servicio.importar();
    await servicio.reintentar('e1');
    await servicio.estado();
    await servicio.ejecuciones();
    expect(request).toHaveBeenCalledWith('/administracion/oag/campania', { method: 'POST' });
    expect(request).toHaveBeenCalledWith('/administracion/oag/ejecuciones/e1/reintentar', { method: 'POST' });
    expect(request).toHaveBeenCalledWith('/administracion/oag/estado', { signal: undefined });
    expect(request).toHaveBeenCalledWith('/administracion/oag/ejecuciones', { signal: undefined });
  });

  it('lee el avance y corrige el consumo del mes', async () => {
    const request = vi.fn().mockResolvedValue({});
    const servicio = createOagService(request);
    await servicio.progreso();
    await servicio.fijarConsumo(212);
    expect(request).toHaveBeenCalledWith('/administracion/oag/progreso', { signal: undefined });
    expect(request).toHaveBeenCalledWith('/administracion/oag/consumo', { method: 'PATCH', body: { usadas: 212 } });
  });
});

describe('panel OAG', () => {
  beforeEach(() => { fetcher.mockReset(); });

  it('lista las cargas con su estado y no ofrece reintentar', async () => {
    responder();
    const panel = montar();
    await flushPromises();
    expect(panel.text()).toContain('Falló');
    expect(panel.text()).toContain('EZE → MAD');
    expect(panel.text()).toContain('OAG respondió HTTP 429');
    expect(boton(panel, 'Reintentar')).toBeUndefined();
    panel.unmount();
  });

  it('sin credencial avisa y deshabilita importar', async () => {
    responder({ ...estadoOk, credencial: false }, []);
    const panel = montar();
    await flushPromises();
    expect(panel.text()).toContain('Sin credencial');
    expect(panel.text()).toContain('OAG_SUBSCRIPTION_KEY');
    expect(boton(panel, 'Importar').attributes('disabled')).toBeDefined();
  });

  it('con el servicio pausado o la cuota en espera lo informa', async () => {
    responder({ ...estadoOk, pausado: true, esperaCuotaMs: 4200 }, []);
    const panel = montar();
    await flushPromises();
    expect(panel.text()).toContain('Servicio pausado');
    expect(panel.text()).toContain('espera de 5 s');
    expect(panel.text()).toContain('Todavía no hay cargas.');
  });

  it('importar abre la carga mensual, no la de los tramos configurados', async () => {
    responder(estadoOk, []);
    const panel = montar();
    await flushPromises();
    await boton(panel, 'Importar').trigger('click');
    await flushPromises();
    const pedidos = fetcher.mock.calls.filter(([, op]) => op?.method === 'POST').map(([ruta]) => ruta);
    expect(pedidos).toEqual(['/administracion/oag/campania']);
    panel.unmount();
  });

  it('importar muestra el mensaje del backend si lo rechaza', async () => {
    responder(estadoOk, [], () => { throw { data: { message: 'OAG pausado' } }; });
    const panel = montar();
    await flushPromises();
    await boton(panel, 'Importar').trigger('click');
    await flushPromises();
    expect(panel.text()).toContain('OAG pausado');
  });

  it('muestra la cuota, el estado de cada tramo, las aerolíneas y el tiempo restante', async () => {
    responder(estadoOk, [], undefined, {
      consumo,
      carga: carga({ id: 'e3', estado: 'running', periodo: '2026-11' }),
      progreso: { tramos: [tramo('EZE', 'completo', 4, 4), tramo('AEP', 'leyendo', 1, 6), tramo('MDZ', 'pendiente', 0, null)], paginas: 5, filas: 50, descartadas: 0, repeticiones: 2 },
      aerolineas: [{ codigo: 'AR', filas: 50, descartadas: 0 }],
      estimacion: { paginasRestantes: 10, llamadas: 10, cortaPorCuota: false, etaMs: 61_000 },
    });
    const panel = montar();
    await flushPromises();
    expect(panel.get('[data-testid="consumo-oag"]').text()).toContain('212 de 1.000 llamadas · quedan 788');
    expect(panel.findAll('[data-testid="tramo-oag"]').map((t) => t.text())).toEqual([
      'EZE → COR4 de 4 páginas · 40 vuelosCompleto',
      'AEP → COR1 de 6 páginas · 10 vuelosLeyendo',
      'MDZ → COR0 páginas · 0 vuelosPendiente',
    ]);
    expect(panel.text()).toContain('2 reintentos por límite de OAG');
    expect(panel.text()).toContain('Termina en ≈ 1 min');
    expect(panel.text()).toContain('AR');
    panel.unmount();
  });

  it('corrige las llamadas usadas fuera del sistema', async () => {
    responder(estadoOk, []);
    const panel = montar();
    await flushPromises();
    await panel.get('[data-testid="corregir-consumo"]').trigger('click');
    await panel.get('[data-testid="form-consumo"]').trigger('submit');
    await flushPromises();
    expect(fetcher).toHaveBeenCalledWith('/administracion/oag/consumo', { method: 'PATCH', body: { usadas: 212 } });
  });
});
