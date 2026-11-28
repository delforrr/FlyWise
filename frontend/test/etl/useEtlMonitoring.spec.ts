import { flushPromises, mount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import EtlServiceHistoryModal from '../../app/features/etl-monitoring/components/EtlServiceHistoryModal.vue';
import { useEtlMonitoring } from '../../app/features/etl-monitoring/composables/useEtlMonitoring';

const fetcher = vi.fn();
const proceso = { id: 'p1', nombre: 'Routes', nombreConjunto: 'OpenFlights', descripcion: '', entidadDestino: 'rutas', pausado: false, configuracionProgramacion: { expresionCron: '', tamanoLote: 2000, maximoReintentos: 2, tiempoLimiteSegundos: 300 } };
const job = { id: 'j1', procesoId: 'p1', fuente: 'rutas', estado: 'completed', filasTotales: 10, filasProcesadas: 8, filasInsertadas: 2, filasDescartadas: 2, iniciadoEn: '2026-10-24T00:00:00Z', finalizadoEn: '2026-10-24T00:00:02Z', durationMs: 2000, mensajeError: null };
const modal = { props: ['open'], template: '<div v-if="open" role="dialog"><slot name="body" /><slot name="footer" /></div>' };
const badge = { template: '<span><slot /></span>' };
const button = { template: '<button><slot /></button>' };
beforeEach(() => {
  fetcher.mockReset();
  fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos' ? [proceso] : url === '/api/etl/historial' ? [job] : []);
  vi.stubGlobal('$fetch', fetcher);
});
describe('Real ETL monitoring', () => {
  it.each([
    { estado: 'completed', texto: 'Completada', pausado: false, mensajeError: null },
    { estado: 'failed', texto: 'Fallida', pausado: true, mensajeError: 'OAG respondió HTTP 403' },
  ])('actualiza el detalle abierto cuando OAG termina como $estado', async ({ texto, pausado, estado, mensajeError }) => {
    vi.useFakeTimers();
    vi.stubGlobal('definePageMeta', vi.fn());
    vi.stubGlobal('useSeoMeta', vi.fn());
    vi.stubGlobal('useRoute', () => ({ hash: '' }));
    const { default: Monitoring } = await import('../../app/pages/admin/index.vue');
    let terminado = false;
    fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos'
      ? [{ ...proceso, nombre: 'OAG', pausado: terminado && pausado }]
      : url === '/api/etl/historial'
        ? [terminado ? { ...job, fuente: 'OAG', estado, mensajeError, filasProcesadas: 70, filasTotales: 74, filasDescartadas: 4 }
          : { ...job, fuente: 'OAG', estado: 'running', filasProcesadas: 0, filasTotales: 0, filasDescartadas: 0, finalizadoEn: null }]
        : []);
    const wrapper = mount(Monitoring, { global: {
      components: { UModal: modal, UBadge: badge, UButton: button, UIcon: badge, UProgress: badge, UAlert: badge, EtlHeaderMetrics: badge, EtlLiveLogFeed: badge, EtlTriggerModal: badge, EtlDiscardedModal: badge },
      stubs: { EtlPipelineList: {
        props: ['pipelines'],
        template: '<button data-test="detalle" @click="$emit(\'view-detail\', pipelines[0])">Detalle</button>',
      } },
    } });
    try {
      await flushPromises();
      await wrapper.get('[data-test="detalle"]').trigger('click');
      const detalle = wrapper.get('[role="dialog"]');
      expect(detalle.get('[role="status"]').text()).toContain('Sincronizando');
      terminado = true;
      await vi.advanceTimersByTimeAsync(5000);
      expect(detalle.get('[role="status"]').text()).toContain(texto);
      expect(detalle.text()).toContain('70');
      expect(detalle.text()).toContain('74 leídas');
      if (mensajeError) expect(detalle.get('[role="alert"]').text()).toBe(mensajeError);
    } finally {
      wrapper.unmount();
      vi.useRealTimers();
    }
  });

  it('actualiza el historial de OAG mientras está abierto y cancela la consulta al cerrarlo', async () => {
    vi.useFakeTimers();
    const monitor = useEtlMonitoring();
    await monitor.refresh();
    fetcher.mockClear();
    fetcher.mockResolvedValueOnce([{ ...job, fuente: 'OAG', estado: 'running' }]);
    fetcher.mockResolvedValueOnce([{ ...job, fuente: 'OAG' }]);
    const wrapper = mount(EtlServiceHistoryModal, {
      props: { servicio: { ...monitor.pipelines.value[0]!, nombre: 'OAG' } },
      global: { components: { UModal: modal, UButton: button } },
    });
    try {
      await flushPromises();
      expect(wrapper.text()).toContain('OAG · En curso');
      await vi.advanceTimersByTimeAsync(5000);
      expect(wrapper.text()).toContain('OAG · Completada');
      const signal = fetcher.mock.lastCall?.[1].signal;
      wrapper.unmount();
      expect(signal?.aborted).toBe(true);
      await vi.advanceTimersByTimeAsync(5000);
      expect(fetcher).toHaveBeenCalledTimes(2);
    } finally {
      if (wrapper.exists()) wrapper.unmount();
      vi.useRealTimers();
    }
  });
  it('requests samples from the current intento or an explicitly selected previous intento', async () => {
    fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos' ? [proceso] : url === '/api/etl/historial' ? [{ ...job, intento: 2 }] : []);
    const monitor = useEtlMonitoring();
    await monitor.refresh();
    const current = monitor.pipelines.value[0]!;
    await monitor.loadSamples(current);
    expect(fetcher).toHaveBeenLastCalledWith('/api/etl/ejecuciones/j1/muestras', expect.objectContaining({ query: { intento: 2 } }));
    await monitor.loadSamples(current, 1);
    expect(fetcher).toHaveBeenLastCalledWith('/api/etl/ejecuciones/j1/muestras', expect.objectContaining({ query: { intento: 1 } }));
  });
  it('derives metricas from persisted executions and does not generate progress', async () => {
    const monitor = useEtlMonitoring();
    expect(monitor.pipelines.value).toEqual([]);
    await monitor.refresh();
    expect(monitor.globalMetrics.value).toMatchObject({ totalAeroRecords: 8, totalDiscardedCount: 2, successRatePercent: 80, activeJobsCount: 0 });
    expect(monitor.pipelines.value[0]).toMatchObject({ progressPercent: 100, averageSpeedRowsPerSec: 4, latestJobId: 'j1' });
  });
  it('reports unknown totals while running and preserves pausado scheduling', async () => {
    fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos' ? [{ ...proceso, pausado: true }] : url === '/api/etl/historial' ? [{ ...job, estado: 'running', finalizadoEn: null, durationMs: null }] : []);
    const monitor = useEtlMonitoring(); await monitor.refresh();
    expect(monitor.pipelines.value[0]).toMatchObject({ estado: 'running', progressPercent: 0 });
    expect(monitor.globalMetrics.value.systemHealth).toBe('syncing');
  });
  it('triggers full ejecuciones, pauses future runs and retries a whole execution', async () => {
    const monitor = useEtlMonitoring(); await monitor.refresh();
    await monitor.triggerSync('p1'); await monitor.pausePipeline('p1'); await monitor.resumePipeline('p1'); await monitor.retryFailed('p1');
    expect(fetcher).toHaveBeenCalledWith('/api/etl/procesos/p1/ejecutar', expect.objectContaining({ method: 'POST' }));
    expect(fetcher).toHaveBeenCalledWith('/api/etl/procesos/p1', expect.objectContaining({ method: 'PATCH', body: { pausado: true } }));
    expect(fetcher).toHaveBeenCalledWith('/api/etl/procesos/p1', expect.objectContaining({ method: 'PATCH', body: { pausado: false } }));
    expect(fetcher).toHaveBeenCalledWith('/api/etl/ejecuciones/j1/reintentar', expect.objectContaining({ method: 'POST' }));
  });
  it('loads persisted samples without changing immutable discard totals', async () => {
    const monitor = useEtlMonitoring(); await monitor.refresh();
    fetcher.mockResolvedValueOnce([{ id: 's1', numeroFila: 2, campo: null, motivo: 'unresolved', muestraOriginal: '{}', creadoEn: '2026-10-24T00:00:00Z' }]);
    await monitor.loadSamples(monitor.pipelines.value[0]!);
    expect(monitor.pipelines.value[0]?.muestrasDescartadas[0]?.campo).toBe('registro');
    expect(monitor.pipelines.value[0]?.filasDescartadas).toBe(2);
  });
  it('surfaces network errors and recovers without inventing successful state', async () => {
    const monitor = useEtlMonitoring(); fetcher.mockRejectedValueOnce(new Error('offline')); await monitor.refresh();
    expect(monitor.error.value).toBe('offline'); expect(monitor.globalMetrics.value.systemHealth).toBe('attention_needed');
    await monitor.refresh(); expect(monitor.error.value).toBeNull();
    monitor.setRefreshInterval(0); expect(monitor.refreshInterval.value).toBe(0);
  });
  it('keeps failures in the history after a successful retry without flagging the source', async () => {
    fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos' ? [proceso] :
      url === '/api/etl/historial' ? [job, { ...job, id: 'previous', estado: 'failed' }] : []);
    const monitor = useEtlMonitoring();
    await monitor.refresh();
    expect(monitor.globalMetrics.value.systemHealth).toBe('optimal');
    expect(monitor.ejecuciones.value).toHaveLength(2);
  });
  it('muestra eventos persistidos de OAG y BTS aun cuando BTS no pertenece a una fuente configurada', async () => {
    const oag = { ...proceso, nombre: 'Tramos OAG' };
    const evento = { id: 'e1', nivel: 'info', mensaje: 'Carga OAG solicitada', creadoEn: '2026-10-24T00:00:00Z' };
    fetcher.mockImplementation(async (url: string) => {
      if (url === '/api/etl/procesos') return [oag];
      if (url === '/api/etl/historial') return [
        { ...job, fuente: 'OAG', estado: 'pending' },
        { ...job, id: 'j2', procesoId: null, fuente: 'BTS', estado: 'pending' },
      ];
      return url.includes('/j1/') ? [evento] : [{ ...evento, id: 'e2', mensaje: 'Carga BTS solicitada' }];
    });
    const monitor = useEtlMonitoring();
    await monitor.refresh();
    expect(monitor.logs.value).toMatchObject([
      { fuente: 'OAG', pipelineName: 'Tramos OAG', mensaje: 'Carga OAG solicitada' },
      { fuente: 'BTS', pipelineName: 'BTS', mensaje: 'Carga BTS solicitada' },
    ]);
  });
});
