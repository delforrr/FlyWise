import { computed, getCurrentInstance, onMounted, onUnmounted } from 'vue';
import { useSondeo } from '~/shared/composables/useSondeo';
import { useEtlData } from './useEtlData';
import type { EtlGlobalMetrics, TriggerSyncOptions } from '../types/etl';

export function useEtlMonitoring() {
  const data = useEtlData();
  const { pipelines, ejecuciones, logs, servicio, refresh } = data;
  const refreshInterval = useState('etl_refresh_interval', () => 5000);
  let mounted = false;
  /** La primera lectura ocurre siempre; después, con la pestaña oculta no se consulta y al volver se actualiza. */
  let primeraLectura = true;
  const sondeo = useSondeo(async () => {
    if (primeraLectura || document.visibilityState !== 'hidden') await refresh();
    primeraLectura = false;
    return mounted;
  }, refreshInterval);
  function alCambiarVisibilidad() {
    if (mounted && document.visibilityState === 'visible') void sondeo.ejecutar();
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
    await (archivo ? servicio.subirArchivo(id, archivo) : servicio.ejecutar(id, autorizadas));
    await refresh();
  }
  if (getCurrentInstance()) {
    onMounted(() => {
      mounted = true;
      document.addEventListener('visibilitychange', alCambiarVisibilidad);
      void sondeo.ejecutar();
    });
    onUnmounted(() => {
      mounted = false;
      sondeo.detener();
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    });
  }
  return { ...data, globalMetrics, refreshInterval, triggerSync, clearLogs: () => { logs.value = []; } };
}
