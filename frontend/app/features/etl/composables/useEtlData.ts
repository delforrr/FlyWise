import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { mensajeBackend } from '~/shared/services/http';
import { createEtlService } from '../services/etlService';
import type { EjecucionHistorial, ProcesoEtl } from '../types/etl';
import type { MuestraDescartada } from '~/shared/types/ejecucion';
import { procesoDesdeApi } from '../utils/mapeoProcesos';

/** Todos sus errores vienen de peticiones: solo se muestra el mensaje del backend, nunca la URL. */
const ERROR_MONITOREO = 'No se pudo consultar el monitoreo. Se reintentará en unos segundos.';

/** Estado compartido de los servicios ETL y su historial. */
export function useEtlData() {
  const servicio = createEtlService(useBackendRequest());
  const pipelines = useState<ProcesoEtl[]>('procesos_etl', () => []);
  const ejecuciones = useState<EjecucionHistorial[]>('ejecuciones_etl', () => []);
  const error = useState<string | null>('etl_error', () => null);
  const isRefreshing = useState('etl_is_refreshing', () => false);
  /** Hubo al menos una respuesta correcta; antes de eso no hay estado que mostrar. */
  const cargado = useState('etl_cargado', () => false);
  const latencyMs = useState('etl_latency', () => 0);
  async function refresh() {
    if (isRefreshing.value) return;
    isRefreshing.value = true;
    const start = performance.now();
    try {
      const [guardados, historial] = await Promise.all([servicio.procesos(), servicio.historial()]);
      ejecuciones.value = historial;
      pipelines.value = guardados.map(p => procesoDesdeApi(p, historial));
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

  return { cargado, pipelines, ejecuciones, error, isRefreshing, latencyMs, refresh, loadSamples, servicio };
}
