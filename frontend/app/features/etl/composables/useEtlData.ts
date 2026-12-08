import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { mensajeBackend } from '~/shared/services/http';
import { createEtlService, type EventoEjecucion } from '../services/etlService';
import type { EjecucionHistorial, EtlLogEntry, ProcesoEtl } from '../types/etl';
import type { MuestraDescartada } from '~/shared/types/ejecucion';
import { procesoDesdeApi, registrosDeEjecucion } from '../utils/mapeoProcesos';

interface EventosCacheados { firma: string; eventos: EventoEjecucion[]; confirmados: boolean }

/** El registro en vivo muestra los eventos de las últimas ejecuciones, hasta este máximo. */
const EJECUCIONES_CON_EVENTOS = 10;
const MAXIMO_REGISTROS = 100;

/**
 * Los eventos de una ejecución terminada se dejan de pedir cuando dos lecturas seguidas ven la misma firma:
 * el backend marca el fin antes de escribir el evento final, y la segunda lectura lo alcanza.
 */
const firmaEjecucion = (job: EjecucionHistorial) => `${job.estado}|${job.intento ?? 0}|${job.finalizadoEn ?? ''}`;
const enCurso = (job: EjecucionHistorial) => job.estado === 'running' || job.estado === 'pending';

/** Todos sus errores vienen de peticiones: solo se muestra el mensaje del backend, nunca la URL. */
const ERROR_MONITOREO = 'No se pudo consultar el monitoreo. Se reintentará en unos segundos.';

/** Estado compartido de los servicios ETL, su historial y el registro de eventos. */
export function useEtlData() {
  const servicio = createEtlService(useBackendRequest());
  const pipelines = useState<ProcesoEtl[]>('procesos_etl', () => []);
  const ejecuciones = useState<EjecucionHistorial[]>('ejecuciones_etl', () => []);
  const logs = useState<EtlLogEntry[]>('etl_logs', () => []);
  const error = useState<string | null>('etl_error', () => null);
  const isRefreshing = useState('etl_is_refreshing', () => false);
  /** Hubo al menos una respuesta correcta; antes de eso no hay estado que mostrar. */
  const cargado = useState('etl_cargado', () => false);
  const latencyMs = useState('etl_latency', () => 0);
  /** Los eventos anteriores a «Limpiar» no vuelven con la siguiente consulta. */
  const limpiadoHasta = useState('etl_log_limpiado', () => '');
  const eventosCache = useState<Record<string, EventosCacheados>>('etl_eventos_cache', () => ({}));

  async function eventosDe(job: EjecucionHistorial) {
    const firma = firmaEjecucion(job);
    const cacheado = eventosCache.value[job.id];
    if (cacheado?.confirmados && cacheado.firma === firma) return cacheado.eventos;
    const eventos = await servicio.eventos(job.id);
    const confirmados = !enCurso(job) && cacheado?.firma === firma;
    return (eventosCache.value[job.id] = { firma, eventos, confirmados }).eventos;
  }

  async function refresh() {
    if (isRefreshing.value) return;
    isRefreshing.value = true;
    const start = performance.now();
    try {
      const [guardados, historial] = await Promise.all([servicio.procesos(), servicio.historial()]);
      ejecuciones.value = historial;
      pipelines.value = guardados.map(p => procesoDesdeApi(p, historial));
      const recientes = historial.slice(0, EJECUCIONES_CON_EVENTOS);
      const vigentes = new Set(recientes.map(job => job.id));
      eventosCache.value = Object.fromEntries(Object.entries(eventosCache.value).filter(([id]) => vigentes.has(id)));
      const registros = await Promise.all(recientes.map(async job => registrosDeEjecucion(job, await eventosDe(job), guardados)));
      logs.value = registros.flat().filter(r => r.timestamp > limpiadoHasta.value).sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, MAXIMO_REGISTROS);
      error.value = null;
      cargado.value = true;
      latencyMs.value = Math.round(performance.now() - start);
    } catch (err) {
      error.value = mensajeBackend(err) ?? ERROR_MONITOREO;
    } finally {
      isRefreshing.value = false;
    }
  }

  /** Muestras descartadas de la última ejecución del proceso; no modifica el proceso recibido. */
  async function loadSamples(proceso: ProcesoEtl, intento = proceso.intento ?? 0): Promise<MuestraDescartada[]> {
    if (!proceso.latestJobId) return [];
    return servicio.muestras(proceso.latestJobId, intento);
  }

  function limpiarRegistro() {
    limpiadoHasta.value = logs.value[0]?.timestamp ?? limpiadoHasta.value;
    logs.value = [];
  }

  return { limpiarRegistro, cargado, pipelines, ejecuciones, logs, error, isRefreshing, latencyMs, refresh, loadSamples, servicio };
}
