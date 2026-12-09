import { onMounted, ref } from 'vue';
import { useSondeo } from '~/shared/composables/useSondeo';
import type { DisparoOmitido, EventoEjecucion } from '../services/etlService';
import type { EjecucionHistorial, ProcesoEtl } from '../types/etl';
import { useEtlData } from './useEtlData';

/** El historial abierto se relee solo; cada lectura programa la siguiente al terminar. */
const RELECTURA_MS = 5000;

/** Se reintenta una ejecución fallida o completada con descartes; el backend valida el resto. */
export const reintentable = (trabajo: EjecucionHistorial) =>
  trabajo.estado === 'failed' || (trabajo.estado === 'completed' && trabajo.filasDescartadas > (trabajo.filasExcluidas ?? 0));

/** Historial de ejecuciones de un servicio y, si es de operaciones, sus disparos omitidos. */
export function useHistorialServicio(servicioEtl: ProcesoEtl) {
  const { servicio } = useEtlData();
  const trabajos = ref<EjecucionHistorial[]>([]);
  const omitidos = ref<DisparoOmitido[]>([]);
  const cargado = ref(false);
  const error = ref(false);
  const reintentando = ref<string>();
  /** Registro por ejecución: el de las que están en curso se relee solo; el resto, al pedirlo. */
  const registros = ref<Record<string, EventoEjecucion[]>>({});
  async function verRegistro(id: string, signal?: AbortSignal) {
    try {
      registros.value = { ...registros.value, [id]: await servicio.eventos(id, signal) };
    } catch {
      // El fallo ya se informó con el aviso compartido de useBackendRequest.
    }
  }

  const { ejecutar: cargar, consultando: cargando } = useSondeo(async (signal) => {
    try {
      const [historial, omisiones] = await Promise.all([
        servicio.historialProceso(servicioEtl.id, signal),
        servicioEtl.operacion ? servicio.disparosOmitidos(servicioEtl.id, signal) : [],
      ]);
      if (signal.aborted) return false;
      trabajos.value = historial;
      omitidos.value = omisiones;
      cargado.value = true;
      error.value = false;
      await Promise.all(historial.filter((t) => t.estado === 'pending' || t.estado === 'running').map((t) => verRegistro(t.id, signal)));
    } catch {
      if (!signal.aborted) error.value = true;
    }
    return true;
  }, RELECTURA_MS);

  async function reintentar(trabajo: EjecucionHistorial) {
    reintentando.value = trabajo.id;
    try {
      await servicio.reintentar(trabajo.id);
      await cargar();
    } catch {
      // El fallo ya se informó con el aviso compartido de useBackendRequest.
    } finally {
      reintentando.value = undefined;
    }
  }

  onMounted(cargar);
  return { trabajos, omitidos, cargando, cargado, error, reintentando, cargar, reintentar, registros, verRegistro };
}
