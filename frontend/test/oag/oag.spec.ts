import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createOagService } from '../../app/features/oag/services/oagService';

import { carga, estadoFuente, stubsPanel } from '../fixtures/fuente';

const fetcher = vi.hoisted(() => vi.fn());
vi.mock('../../app/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => fetcher }));

const { default: OagPanel } = await import('../../app/features/oag/components/OagPanel.vue');
const estadoOk = estadoFuente({ credencial: true, esperaCuotaMs: 0 });
const fallida = carga({ estado: 'failed', periodo: '2026-10', alcance: 'EZE → MAD', filasProcesadas: 3, filasDescartadas: 1, mensajeError: 'OAG respondió HTTP 429', reintentable: true, vigente: false });

/** Responde las lecturas del panel; `escritura` atiende los POST. */
function responder(estado = estadoOk, cargas = [fallida], escritura: () => unknown = () => ({ ejecucionId: 'e2' })) {
  fetcher.mockImplementation(async (path: string, op?: { method?: string }) => {
    if (op?.method === 'POST') return escritura();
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
    await servicio.ejecutar();
    await servicio.reintentar('e1');
    await servicio.estado();
    await servicio.ejecuciones();
    expect(request).toHaveBeenCalledWith('/administracion/oag/ejecutar', { method: 'POST', body: {} });
    expect(request).toHaveBeenCalledWith('/administracion/oag/ejecuciones/e1/reintentar', { method: 'POST' });
    expect(request).toHaveBeenCalledWith('/administracion/oag/estado', { signal: undefined });
    expect(request).toHaveBeenCalledWith('/administracion/oag/ejecuciones', { signal: undefined });
  });
});

describe('panel OAG', () => {
  beforeEach(() => { fetcher.mockReset(); });

  it('lista las cargas con su estado y reintenta una fallida', async () => {
    responder();
    const panel = montar();
    await flushPromises();
    expect(panel.text()).toContain('Falló');
    expect(panel.text()).toContain('EZE → MAD');
    expect(panel.text()).toContain('OAG respondió HTTP 429');
    await boton(panel, 'Reintentar').trigger('click');
    await flushPromises();
    expect(fetcher).toHaveBeenCalledWith('/administracion/oag/ejecuciones/e1/reintentar', { method: 'POST' });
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

  it('importar muestra el mensaje del backend si lo rechaza', async () => {
    responder(estadoOk, [], () => { throw { data: { message: 'OAG pausado' } }; });
    const panel = montar();
    await flushPromises();
    await boton(panel, 'Importar').trigger('click');
    await flushPromises();
    expect(panel.text()).toContain('OAG pausado');
  });
});
