import { onScopeDispose, ref } from 'vue';
import type { CambioFuente } from '../services/etlService';
import { useEtlData } from './useEtlData';

const LIMITE_CAMBIOS = 10;

/** Poblaciones publicadas por otra fuente que cambiarían al ejecutar el servicio; se piden a demanda. */
export function useCambiosFuente(procesoId: () => string) {
  const { servicio } = useEtlData();
  const cambios = ref<CambioFuente[]>([]);
  const cargando = ref(false);
  const error = ref(false);
  const pagina = ref(1);
  const controller = new AbortController();
  const { signal } = controller;
  onScopeDispose(() => controller.abort());

  async function cargar(paginaNueva: number) {
    cargando.value = true;
    error.value = false;
    try {
      const resultado = await servicio.cambiosDeFuente(procesoId(), paginaNueva, LIMITE_CAMBIOS, signal);
      if (signal.aborted) return;
      pagina.value = paginaNueva;
      cambios.value = resultado;
    } catch {
      if (!signal.aborted) error.value = true;
    } finally {
      if (!signal.aborted) cargando.value = false;
    }
  }
  return { cambios, cargando, error, pagina, limite: LIMITE_CAMBIOS, cargar };
}
