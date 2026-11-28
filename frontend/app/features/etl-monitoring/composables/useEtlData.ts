import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { describirProgramacion } from '../utils/programacion';
import type { ProcesoEtl, StoredPipeline, EtlJobRecord, EtlLogEntry, DiscardedRowRecord } from '../types/etl';

type EventoApi = { id: string; creadoEn: string; nivel: EtlLogEntry['nivel']; mensaje: string };
interface EventosCacheados { firma: string; eventos: EventoApi[]; confirmados: boolean }

/**
 * Los eventos de una ejecución terminada se dejan de pedir cuando dos lecturas seguidas ven la misma firma:
 * el backend marca el fin antes de escribir el evento final, y la segunda lectura lo alcanza.
 */
const firmaEjecucion = (job: EtlJobRecord) => `${job.estado}|${job.intento ?? 0}|${job.finalizadoEn ?? ''}`;
const enCurso = (job: EtlJobRecord) => job.estado === 'running' || job.estado === 'pending';

/** Mensaje legible del backend; nunca la URL ni el código HTTP crudo. */
function mensajeError(error: unknown) {
  const data = (error as { data?: { message?: unknown } } | null)?.data;
  return typeof data?.message === 'string' ? data.message : 'No se pudo consultar el monitoreo. Se reintentará en unos segundos.';
}

export function useEtlData() {
  const request = useBackendRequest();
  const pipelines = useState<ProcesoEtl[]>('procesos_etl', () => []);
  const ejecuciones = useState<EtlJobRecord[]>('ejecuciones_etl', () => []);
  const logs = useState<EtlLogEntry[]>('etl_logs', () => []);
  const error = useState<string | null>('etl_error', () => null);
  const isRefreshing = useState('etl_is_refreshing', () => false);
  const latencyMs = useState('etl_latency', () => 0);
  const eventosCache = useState<Record<string, EventosCacheados>>('etl_eventos_cache', () => ({}));

  async function eventosDe(job: EtlJobRecord) {
    const firma = firmaEjecucion(job);
    const cacheado = eventosCache.value[job.id];
    if (cacheado?.confirmados && cacheado.firma === firma) return cacheado.eventos;
    const eventos = await request<EventoApi[]>(`/etl/ejecuciones/${job.id}/eventos`);
    const confirmados = !enCurso(job) && cacheado?.firma === firma;
    return (eventosCache.value[job.id] = { firma, eventos, confirmados }).eventos;
  }

  async function refresh() {
    if (isRefreshing.value) return;
    isRefreshing.value = true;
    const start = performance.now();
    try {
      const [stored, history] = await Promise.all([
        request<StoredPipeline[]>('/etl/procesos'), request<EtlJobRecord[]>('/etl/historial'),
      ]);
      ejecuciones.value = history;
      pipelines.value = stored.map(p => {
        const job = history.find(j => j.procesoId === p.id);
        const plan = p.configuracionProgramacion;
        const scheduleDescription = describirProgramacion(plan?.expresionCron, plan?.zonaHoraria);
        let estado: ProcesoEtl['estado'] = 'idle';
        if (job?.estado === 'running' || job?.estado === 'pending') estado = 'running';
        else if (p.pausado) estado = 'pausado';
        else if (job?.estado === 'failed') estado = 'error';
        else if (job?.estado === 'completed') estado = 'success';
        return {
          ...p, icon: 'i-lucide-database', latestJobId: job?.id, intento: job?.intento ?? 0,
          estado, estadoEjecucion: job?.estado,
          filasProcesadas: job?.filasProcesadas ?? 0, filasDescartadas: job?.filasDescartadas ?? 0,
          totalEstimatedRows: job?.filasTotales ?? 0,
          progressPercent: job?.estado === 'completed' ? 100 : 0,
          lastSyncAt: job?.finalizadoEn ?? null, nextScheduledSync: scheduleDescription, scheduleDescription,
          averageSpeedRowsPerSec: job?.durationMs ? Math.round(job.filasProcesadas * 1000 / job.durationMs) : 0,
          currentStepMessage: job?.mensajeError ?? (job?.estado === 'running' ? 'Procesando; total definitivo al finalizar.' : job?.estado === 'pending' ? 'Esperando al worker.' : 'Listo para ejecutar.'),
          muestrasDescartadas: [],
        } satisfies ProcesoEtl;
      });
      const recent = history.slice(0, 10);
      const recientes = new Set(recent.map(job => job.id));
      for (const id of Object.keys(eventosCache.value)) if (!recientes.has(id)) delete eventosCache.value[id];
      logs.value = (await Promise.all(recent.map(async job => {
        const eventos = await eventosDe(job);
        return eventos.map(e => ({ ...e, timestamp: e.creadoEn, procesoId: job.procesoId ?? job.fuente, fuente: job.fuente, pipelineName: stored.find(p => p.id === job.procesoId)?.nombre ?? job.fuente }));
      }))).flat().sort((a,b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 100);
      error.value = null;
      latencyMs.value = Math.round(performance.now() - start);
    } catch (err) {
      error.value = mensajeError(err);
    } finally { isRefreshing.value = false; }
  }
  async function loadSamples(proceso: ProcesoEtl, intento = proceso.intento ?? 0) {
    if (!proceso.latestJobId) return;
    const samples = await request<(Omit<DiscardedRowRecord, 'timestamp'> & { creadoEn: string; campo: string | null })[]>(`/etl/ejecuciones/${proceso.latestJobId}/muestras`, { query: { intento } });
    proceso.muestrasDescartadas = samples.map(s => ({ ...s, campo: s.campo ?? 'registro', timestamp: s.creadoEn }));
  }
  return { pipelines, ejecuciones, logs, error, isRefreshing, latencyMs, refresh, loadSamples, request };
}
