import { flushPromises, mount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { toRaw } from 'vue';
import EtlServiceHistoryModal from '../../app/features/etl/components/EtlServiceHistoryModal.vue';
import { useEtlMonitoring } from '../../app/features/etl/composables/useEtlMonitoring';

// El SSE en vivo no se prueba aquí: se evita que la página abra una conexión de red real.
vi.mock('../../app/features/etl/services/monitoreoService', async (original) => ({
  ...(await original<object>()),
  conectarFlujoMonitoreo: vi.fn(() => new Promise<void>(() => {})),
}));

const fetcher = vi.fn();
const proceso = { id: 'p1', nombre: 'Routes', descripcion: '', entidadDestino: 'rutas', pausado: false, configuracionProgramacion: { expresionCron: '', tamanoLote: 2000, maximoReintentos: 2, tiempoLimiteSegundos: 300 } };
const job = { id: 'j1', servicioId: 'p1', proveedor: 'OpenFlights', estado: 'completed', filasTotales: 10, filasProcesadas: 8, filasInsertadas: 2, filasDescartadas: 2, iniciadoEn: '2026-10-24T00:00:00Z', finalizadoEn: '2026-10-24T00:00:02Z', durationMs: 2000, mensajeError: null };
const modalDescartes = { template: '<i />' };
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
        ? [terminado ? { ...job, proveedor: 'OAG', estado, mensajeError, filasProcesadas: 70, filasTotales: 74, filasDescartadas: 4 }
          : { ...job, proveedor: 'OAG', estado: 'running', filasProcesadas: 0, filasTotales: 0, filasDescartadas: 0, finalizadoEn: null }]
        : []);
    const wrapper = mount(Monitoring, { global: {
      components: { UModal: modal, UBadge: badge, UButton: button, UIcon: badge, UProgress: badge, UAlert: badge, EtlHeaderMetrics: badge, EtlMetricasSistema: badge, EtlColasMonitoreo: badge, EtlLiveLogFeed: badge, EtlTriggerModal: badge, EtlDiscardedModal: badge },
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
    fetcher.mockResolvedValueOnce([{ ...job, proveedor: 'OAG', estado: 'running' }]);
    fetcher.mockResolvedValueOnce([{ ...job, proveedor: 'OAG' }]);
    const wrapper = mount(EtlServiceHistoryModal, {
      props: { servicio: { ...monitor.pipelines.value[0]!, nombre: 'OAG' } },
      global: { components: { UModal: modal, UButton: button }, stubs: { EtlDiscardedModal: modalDescartes } },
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
    fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos' ? [{ ...proceso, pausado: true }] : url === '/api/etl/historial' ? [{ ...job, estado: 'running', finalizadoEn: null, durationMs: null, filasTotales: 0, filasProcesadas: 0, filasDescartadas: 0 }] : []);
    const monitor = useEtlMonitoring(); await monitor.refresh();
    expect(monitor.pipelines.value[0]).toMatchObject({ estado: 'running', progressPercent: null });
    expect(monitor.globalMetrics.value.systemHealth).toBe('syncing');
  });
  it('la carga guiada reanuda la fuente incluida antes de ejecutarla', async () => {
    fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos' ? [{ ...proceso, esSistema: true, pausado: true }] : []);
    const monitor = useEtlMonitoring(); await monitor.refresh();
    await monitor.iniciarCatalogo('rutas');
    const llamadas = fetcher.mock.calls.map(([url]) => url);
    expect(llamadas.indexOf('/api/etl/procesos/p1')).toBeGreaterThan(-1);
    expect(llamadas.indexOf('/api/etl/procesos/p1')).toBeLessThan(llamadas.indexOf('/api/etl/procesos/p1/ejecutar'));
  });
  it('dispara una ejecución completa del servicio', async () => {
    const monitor = useEtlMonitoring(); await monitor.refresh();
    await monitor.triggerSync('p1');
    expect(fetcher).toHaveBeenCalledWith('/api/etl/procesos/p1/ejecutar', expect.objectContaining({ method: 'POST' }));
  });
  it('sube el archivo de un servicio de archivo como multipart en lugar de ejecutarlo', async () => {
    const monitor = useEtlMonitoring(); await monitor.refresh();
    const archivo = new File(['nombre\nArgentina\n'], 'paises.csv');
    await monitor.triggerSync({ procesoId: 'p1', archivo });
    const llamada = fetcher.mock.calls.find(([url]) => url === '/api/etl/procesos/p1/archivo');
    expect(llamada?.[1]).toMatchObject({ method: 'POST' });
    expect((llamada?.[1] as { body: FormData }).body.get('archivo')).toBeInstanceOf(File);
    expect(fetcher).not.toHaveBeenCalledWith('/api/etl/procesos/p1/ejecutar', expect.anything());
  });
  it('reintenta desde el historial del servicio una ejecución fallida o con descartes', async () => {
    const fallida = { ...job, id: 'j2', estado: 'failed', filasDescartadas: 0, mensajeError: 'HTTP 500' };
    const sinDescartes = { ...job, id: 'j3', filasDescartadas: 0 };
    fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos' ? [proceso] : url.endsWith('/historial') ? [job, fallida, sinDescartes] : []);
    const monitor = useEtlMonitoring(); await monitor.refresh();
    const wrapper = mount(EtlServiceHistoryModal, {
      props: { servicio: monitor.pipelines.value[0]! },
      global: { components: { UModal: modal, UButton: { template: `<button @click="$emit('click')"><slot /></button>` } }, stubs: { EtlDiscardedModal: true } },
    });
    await flushPromises();
    const botones = wrapper.findAll('li button').filter(b => b.text() === 'Reintentar');
    expect(botones).toHaveLength(2);
    await botones[1]!.trigger('click');
    await flushPromises();
    expect(fetcher).toHaveBeenCalledWith('/api/etl/ejecuciones/j2/reintentar', expect.objectContaining({ method: 'POST' }));
    wrapper.unmount();
  });
  it('devuelve las muestras persistidas sin modificar el proceso recibido', async () => {
    const monitor = useEtlMonitoring(); await monitor.refresh();
    const proceso = monitor.pipelines.value[0]!;
    const antes = structuredClone(toRaw(proceso));
    fetcher.mockResolvedValueOnce([{ id: 's1', numeroFila: 2, campo: null, motivo: 'unresolved', muestraOriginal: '{}', creadoEn: '2026-10-24T00:00:00Z' }]);
    const muestras = await monitor.loadSamples(proceso);
    expect(muestras).toEqual([expect.objectContaining({ id: 's1', campo: null, creadoEn: '2026-10-24T00:00:00Z' })]);
    expect(toRaw(proceso)).toEqual(antes);
    expect(proceso.filasDescartadas).toBe(2);
  });
  it('surfaces network errors and recovers without inventing successful state', async () => {
    const monitor = useEtlMonitoring(); fetcher.mockRejectedValueOnce(new Error('offline')); await monitor.refresh();
    expect(monitor.error.value).toBe('No se pudo consultar el monitoreo. Se reintentará en unos segundos.'); expect(monitor.globalMetrics.value.systemHealth).toBe('attention_needed');
    await monitor.refresh(); expect(monitor.error.value).toBeNull();
  });
  it('no afirma «Al día» antes de la primera respuesta', () => {
    const monitor = useEtlMonitoring();
    expect(monitor.globalMetrics.value.systemHealth).toBe('loading');
  });
  it('una fuente con advertencias requiere atención', async () => {
    fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos' ? [proceso] :
      url === '/api/etl/historial' ? [{ ...job, conAdvertencias: true }] : []);
    const monitor = useEtlMonitoring();
    await monitor.refresh();
    expect(monitor.pipelines.value[0]?.estado).toBe('advertencia');
    expect(monitor.globalMetrics.value.systemHealth).toBe('attention_needed');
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
        { ...job, proveedor: 'OAG', estado: 'pending' },
        { ...job, id: 'j2', servicioId: 'servicio-bts', proveedor: 'BTS', estado: 'pending' },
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

  describe('consultas del monitoreo', () => {
    const eventosPedidos = () => fetcher.mock.calls.filter(([url]) => String(url).endsWith('/eventos')).length;

    it('confirma una vez los eventos de una ejecución terminada y después no los vuelve a pedir', async () => {
      const monitor = useEtlMonitoring();
      for (let i = 0; i < 4; i++) await monitor.refresh();
      expect(eventosPedidos()).toBe(2);
    });

    it('alcanza el evento final escrito después de marcar la ejecución como terminada', async () => {
      let eventos: { id: string; creadoEn: string; nivel: string; mensaje: string }[] = [];
      fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos' ? [proceso]
        : url === '/api/etl/historial' ? [job] : url.endsWith('/eventos') ? eventos : []);
      const monitor = useEtlMonitoring();
      await monitor.refresh();
      eventos = [{ id: 'e1', creadoEn: '2026-10-24T00:00:03Z', nivel: 'info', mensaje: 'Ingesta completada' }];
      await monitor.refresh();
      await monitor.refresh();
      expect(monitor.logs.value.map((l) => l.mensaje)).toEqual(['Ingesta completada']);
    });

    it('sigue pidiendo los eventos mientras la ejecución está en curso y una vez más al terminar', async () => {
      let estado = 'running';
      fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos' ? [proceso]
        : url === '/api/etl/historial' ? [{ ...job, estado, finalizadoEn: estado === 'running' ? null : job.finalizadoEn }] : []);
      const monitor = useEtlMonitoring();
      await monitor.refresh();
      await monitor.refresh();
      expect(eventosPedidos()).toBe(2);
      estado = 'completed';
      for (let i = 0; i < 3; i++) await monitor.refresh();
      expect(eventosPedidos()).toBe(4);
    });

    it('muestra el mensaje del backend o uno legible, nunca la petición cruda', async () => {
      fetcher.mockRejectedValueOnce(Object.assign(new Error('[GET] "/api/etl/procesos": 500 Internal Server Error'), { data: {} }));
      const monitor = useEtlMonitoring();
      await monitor.refresh();
      expect(monitor.error.value).toBe('No se pudo consultar el monitoreo. Se reintentará en unos segundos.');
    });

    it('carga al montar aunque la pestaña esté oculta, no sondea oculta y actualiza al volver', async () => {
      vi.useFakeTimers();
      const visibilidad = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      const wrapper = mount({ setup: () => useEtlMonitoring(), template: '<div />' });
      try {
        await flushPromises();
        expect(fetcher).toHaveBeenCalledWith('/api/etl/procesos', expect.anything());
        fetcher.mockClear();
        await vi.advanceTimersByTimeAsync(15000);
        expect(fetcher).not.toHaveBeenCalled();
        visibilidad.mockReturnValue('visible');
        document.dispatchEvent(new Event('visibilitychange'));
        await flushPromises();
        expect(fetcher).toHaveBeenCalledWith('/api/etl/procesos', expect.anything());
      } finally {
        wrapper.unmount();
        visibilidad.mockRestore();
        vi.useRealTimers();
      }
    });
  });
});
