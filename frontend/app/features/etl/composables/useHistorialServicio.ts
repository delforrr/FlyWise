import { onMounted, onScopeDispose, ref } from 'vue';
import type { DisparoOmitido } from '../services/etlService';
import type { EtlJobRecord, ProcesoEtl } from '../types/etl';
import { useEtlData } from './useEtlData';

/** El historial abierto se relee solo; cada lectura programa la siguiente al terminar. */
const RELECTURA_MS = 5000;

/** Se reintenta una ejecución fallida o completada con descartes; el backend valida el resto. */
export const reintentable = (trabajo: EtlJobRecord) =>
  trabajo.estado === 'failed' || (trabajo.estado === 'completed' && trabajo.filasDescartadas > 0);

/** Historial de ejecuciones de un servicio y, si es de operaciones, sus disparos omitidos. */
export function useHistorialServicio(servicioEtl: ProcesoEtl) {
  const { servicio } = useEtlData();
  const trabajos = ref<EtlJobRecord[]>([]);
  const omitidos = ref<DisparoOmitido[]>([]);
  const cargando = ref(false);
  const cargado = ref(false);
  const error = ref(false);
  const reintentando = ref<string>();
  const controller = new AbortController();
  const { signal } = controller;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function cargar() {
    if (cargando.value || signal.aborted) return;
    clearTimeout(timer);
    cargando.value = true;
    try {
      const [historial, omisiones] = await Promise.all([
        servicio.historialProceso(servicioEtl.id, signal),
        servicioEtl.operacion ? servicio.disparosOmitidos(servicioEtl.id, signal) : [],
      ]);
      if (signal.aborted) return;
      trabajos.value = historial;
      omitidos.value = omisiones;
      cargado.value = true;
      error.value = false;
    } catch {
      if (!signal.aborted) error.value = true;
    } finally {
      cargando.value = false;
      if (!signal.aborted) timer = setTimeout(cargar, RELECTURA_MS);
    }
  }

  async function reintentar(trabajo: EtlJobRecord) {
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
  onScopeDispose(() => {
    controller.abort();
    clearTimeout(timer);
  });
  return { trabajos, omitidos, cargando, cargado, error, reintentando, cargar, reintentar };
}
