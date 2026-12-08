import { computed, getCurrentInstance, onMounted, onUnmounted } from 'vue';
import { useSondeo } from '~/shared/composables/useSondeo';
import { useEtlData } from './useEtlData';
import { useMonitoreoEnVivo } from './useMonitoreoEnVivo';
import { aplicarAvanceVivo } from '../utils/mapeoProcesos';
import { tieneProblema } from '../utils/estadoEtl';
import type { EtlGlobalMetrics, TargetEntity, TriggerSyncOptions } from '../types/etl';

export function useEtlMonitoring() {
  const data = useEtlData();
  const { pipelines, ejecuciones, servicio, refresh } = data;
  /** Colas y avance real llegan por SSE; el historial sigue por sondeo porque trae eventos y descartes. */
  const enVivo = useMonitoreoEnVivo();
  const pipelinesVivos = computed(() => {
    const activas = enVivo.instantanea.value?.ejecuciones ?? [];
    return activas.length ? pipelines.value.map(p => aplicarAvanceVivo(p, activas)) : pipelines.value;
  });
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
    const atencion = data.error.value || pipelines.value.some(tieneProblema);
    const salud = atencion ? 'attention_needed' : data.cargado.value ? healthyStatus : 'loading';
    return { totalAeroRecords: totalRecords, totalDiscardedCount: totalDiscarded, activeJobsCount: activa,
      successRatePercent: totalRecords + totalDiscarded ? 100 * totalRecords / (totalRecords + totalDiscarded) : 0,
      systemHealth: salud,
      lastGlobalSync: ejecuciones.value.find(j => j.finalizadoEn)?.finalizadoEn ?? 'Sin ejecuciones',
    };
  });
  async function triggerSync(options: TriggerSyncOptions | string) {
    const id = typeof options === 'string' ? options : options.procesoId;
    const eleccion = typeof options === 'string' ? {} : { autorizarCambioFuente: options.autorizarCambioFuente, periodo: options.periodo };
    const archivo = typeof options === 'string' ? undefined : options.archivo;
    await (archivo ? servicio.subirArchivo(id, archivo) : servicio.ejecutar(id, eleccion));
    await refresh();
  }
  /** Primera carga de un catálogo con su fuente incluida; la reanuda si estaba pausada. */
  async function iniciarCatalogo(entidad: TargetEntity) {
    const fuente = pipelines.value.find(p => p.esSistema && p.entidadDestino === entidad);
    if (!fuente) return;
    if (fuente.pausado) await servicio.actualizar(fuente.id, { pausado: false });
    await servicio.ejecutar(fuente.id);
    await refresh();
  }
  if (getCurrentInstance()) {
    onMounted(() => {
      mounted = true;
      document.addEventListener('visibilitychange', alCambiarVisibilidad);
      void sondeo.ejecutar();
      enVivo.iniciar();
    });
    onUnmounted(() => {
      mounted = false;
      sondeo.detener();
      enVivo.detener();
      document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    });
  }
  return {
    ...data,
    pipelines: pipelinesVivos,
    colas: computed(() => enVivo.instantanea.value?.colas ?? []),
    enVivo: computed(() => enVivo.conectado.value),
    errorEnVivo: enVivo.error,
    globalMetrics, refreshInterval,
    triggerSync,
    iniciarCatalogo,
    clearLogs: data.limpiarRegistro,
  };
}
