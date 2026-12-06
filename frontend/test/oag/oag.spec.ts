import { flushPromises, mount } from '@vue/test-utils';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createOagService } from '../../app/features/oag/services/oagService';

const fetcher = vi.hoisted(() => vi.fn());
vi.mock('../../app/shared/composables/useBackendRequest', () => ({ useBackendRequest: () => fetcher }));

const { default: OagPanel } = await import('../../app/features/oag/components/OagPanel.vue');
const estadoOk = { credencialConfigurada: true, pausado: false, esperaCuotaMs: 0 };
const fallida = { id: 'e1', estado: 'failed', intento: 1, periodo: '2026-10', origenCodigo: 'EZE', destinoCodigo: 'MAD', filasProcesadas: 3, filasDescartadas: 1, mensajeError: 'OAG respondió HTTP 429' };

function montar() {
  return mount(OagPanel, { global: { stubs: {
    UButton: { props: ['disabled'], emits: ['click'], template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>' },
    UBadge: { props: ['label'], template: '<span>{{ label }}</span>' },
    UAlert: { props: ['description'], template: '<div role="note">{{ description }}</div>' },
    UProgress: true,
    UEmpty: { props: ['title'], template: '<p>{{ title }}</p>' },
  } } });
}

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

  it('lista las ejecuciones con su estado y reintenta una fallida', async () => {
    fetcher.mockImplementation(async (path: string, op?: { method?: string }) =>
      path.endsWith('/estado') ? estadoOk : op?.method === 'POST' ? { ejecucionId: 'e2' } : [fallida]);
    const panel = montar();
    await flushPromises();
    expect(panel.text()).toContain('Fallida');
    expect(panel.text()).toContain('EZE → MAD');
    expect(panel.text()).toContain('OAG respondió HTTP 429');
    await panel.findAll('button').find((b) => b.text() === 'Reintentar')!.trigger('click');
    await flushPromises();
    expect(fetcher).toHaveBeenCalledWith('/administracion/oag/ejecuciones/e1/reintentar', { method: 'POST' });
    expect(panel.text()).toContain('Reintento encolado');
  });

  it('sin credencial avisa y deshabilita ejecutar', async () => {
    fetcher.mockImplementation(async (path: string) => path.endsWith('/estado') ? { ...estadoOk, credencialConfigurada: false } : []);
    const panel = montar();
    await flushPromises();
    expect(panel.text()).toContain('Sin credencial');
    expect(panel.get('[role="note"]').text()).toContain('credencial');
    expect(panel.findAll('button').find((b) => b.text() === 'Ejecutar carga')!.attributes('disabled')).toBeDefined();
  });

  it('con el servicio pausado o la cuota en espera lo informa', async () => {
    fetcher.mockImplementation(async (path: string) => path.endsWith('/estado') ? { ...estadoOk, pausado: true, esperaCuotaMs: 4200 } : []);
    const panel = montar();
    await flushPromises();
    expect(panel.text()).toContain('Servicio pausado');
    expect(panel.text()).toContain('espera de 5 s');
    expect(panel.text()).toContain('Todavía no hay ejecuciones OAG.');
  });

  it('ejecutar muestra el mensaje del backend si lo rechaza', async () => {
    fetcher.mockImplementation(async (path: string, op?: { method?: string }) => {
      if (op?.method === 'POST') throw { data: { message: 'OAG pausado' } };
      return path.endsWith('/estado') ? estadoOk : [];
    });
    const panel = montar();
    await flushPromises();
    await panel.findAll('button').find((b) => b.text() === 'Ejecutar carga')!.trigger('click');
    await flushPromises();
    expect(panel.get('[role="alert"]').text()).toBe('OAG pausado');
  });
});
