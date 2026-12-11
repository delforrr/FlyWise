import { flushPromises, mount } from '@vue/test-utils';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { toRaw } from 'vue';
import CargasFuente from '../../app/features/etl/components/CargasFuente.vue';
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
const button = { template: '<button><slot /></button>' };
/** Las pestañas y el historial tabular: los stubs muestran todas las pestañas y las acciones de cada fila a la vista. */
const historial = {
  UTabs: { template: '<div><slot name="resumen" /><slot name="historial" /><slot name="pendientes" /><slot name="configuracion" /></div>' },
  UTable: {
    props: ['data', 'columns'],
    template: `<table><tr v-for="fila in data" :key="fila.id"><td v-for="c in columns" :key="c.id"><slot :name="c.id + '-cell'" :row="{ original: fila }" /></td></tr></table>`,
  },
  UDropdownMenu: { props: ['items'], template: '<div><button v-for="i in items" :key="i.label" @click="i.onSelect()">{{ i.label }}</button></div>' },
  UBadge: { template: '<span><slot /></span>' },
};
beforeEach(() => {
  fetcher.mockReset();
  fetcher.mockImplementation(async (url: string) => url === '/api/etl/procesos' ? [proceso] : url === '/api/etl/historial' ? [job] : []);
  vi.stubGlobal('$fetch', fetcher);
  vi.stubGlobal('useRoute', () => ({ hash: '' }));
});
describe('Real ETL monitoring', () => {
  it('actualiza el historial de OAG mientras está abierto y cancela la consulta al cerrarlo', async () => {
    vi.useFakeTimers();
    const monitor = useEtlMonitoring();
    await monitor.refresh();
    fetcher.mockClear();
    let lecturas = 0;
    fetcher.mockImplementation(async (url: string) => url.endsWith('/eventos')
      ? [{ id: 'e1', creadoEn: '2026-10-24T00:00:01Z', nivel: 'info', mensaje: 'Carga OAG solicitada' }]
      : [{ ...job, proveedor: 'OAG', estado: lecturas++ ? 'completed' : 'running' }]);
    const consultas = () => fetcher.mock.calls.filter(([url]) => !String(url).endsWith('/eventos'));
    const wrapper = mount(CargasFuente, {
      props: { proceso: { ...monitor.pipelines.value[0]!, nombre: 'OAG' } },
      global: { components: { UModal: modal, UButton: button, ...historial }, stubs: { EtlDiscardedModal: modalDescartes } },
    });
    try {
      await flushPromises();
      expect(wrapper.text()).toContain('Carga en curso');
      expect(wrapper.text()).toContain('Carga OAG solicitada');
      await vi.advanceTimersByTimeAsync(5000);
      expect(wrapper.text()).not.toContain('Carga en curso');
      expect(wrapper.find('table').text()).toContain('Bien');
      const signal = consultas().at(-1)?.[1].signal;
      wrapper.unmount();
      expect(signal?.aborted).toBe(true);
      await vi.advanceTimersByTimeAsync(5000);
      expect(consultas()).toHaveLength(2);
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
    const wrapper = mount(CargasFuente, {
      props: { proceso: monitor.pipelines.value[0]! },
      global: { components: { UModal: modal, UButton: { template: `<button @click="$emit('click')"><slot /></button>` }, ...historial }, stubs: { EtlDiscardedModal: true } },
    });
    await flushPromises();
    const botones = wrapper.findAll('table button').filter(b => b.text() === 'Reintentar');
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

  describe('consultas del monitoreo', () => {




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
