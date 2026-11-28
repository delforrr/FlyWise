import { computed, getCurrentInstance, onMounted, onUnmounted } from 'vue';
import { useEtlData } from './useEtlData';
import type { EtlGlobalMetrics, TriggerSyncOptions } from '../types/etl';

export function useEtlMonitoring() {
  const data = useEtlData();
  const { pipelines, ejecuciones, logs, request, refresh } = data;
  const refreshInterval = useState('etl_refresh_interval', () => 5000);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let mounted = false;
  /** La primera lectura ocurre siempre; después, con la pestaña oculta no se consulta y al volver se actualiza. */
  let consultando = false;
  let primeraLectura = true;
  async function tick() {
    if (consultando) return;
    consultando = true;
    clearTimeout(timer);
    try {
      if (primeraLectura || document.visibilityState !== 'hidden') await refresh();
      primeraLectura = false;
    } finally {
      consultando = false;
    }
    if (mounted && refreshInterval.value > 0) timer = setTimeout(tick, refreshInterval.value);
  }
  function alCambiarVisibilidad() {
    if (mounted && document.visibilityState === 'visible') void tick();
  }
  const globalMetrics = computed<EtlGlobalMetrics>(() => {
    const totalRecords = ejecuciones.value.reduce((sum,j) => sum + j.filasProcesadas, 0);
    const totalDiscarded = ejecuciones.value.reduce((sum,j) => sum + j.filasDescartadas, 0);
    const activa = ejecuciones.value.filter(j => j.estado === 'running' || j.estado === 'pending').length;
    const healthyStatus = activa ? 'syncing' : 'optimal';
    return { totalAeroRecords: totalRecords, totalDiscardedCount: totalDiscarded, activeJobsCount: activa,
      successRatePercent: totalRecords + totalDiscarded ? 100 * totalRecords / (totalRecords + totalDiscarded) : 0,
      systemHealth: data.error.value || pipelines.value.some(p => p.estado === 'error') ? 'attention_needed' : healthyStatus,
      lastGlobalSync: ejecuciones.value.find(j => j.finalizadoEn)?.finalizadoEn ?? 'Sin ejecuciones',
    };
  });
  async function triggerSync(options: TriggerSyncOptions | string) {
    const id = typeof options === 'string' ? options : options.procesoId;
    const autorizadas = typeof options === 'string' ? undefined : options.autorizarCambioFuente;
    const archivo = typeof options === 'string' ? undefined : options.archivo;
    if (archivo) {
      const body = new FormData();
      body.append('archivo', archivo, archivo.name);
      await request(`/etl/procesos/${id}/archivo`, { method: 'POST', body });
      return refresh();
    }
    await request(`/etl/procesos/${id}/ejecutar`, {
      method: 'POST',
      ...(autorizadas?.length && { body: { autorizarCambioFuente: autorizadas } }),
    });
    await refresh();
  }
  if (getCurrentInstance()) {
    onMounted(() => {
      mounted = true;
      document.addEventListener('visibilitychange', alCambiarVisibilidad);
      void tick();
    });
    onUnmounted(() => {
      mounted = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    });
  }
  return { ...data, globalMetrics, refreshInterval, triggerSync, clearLogs: () => { logs.value = []; } };
}
