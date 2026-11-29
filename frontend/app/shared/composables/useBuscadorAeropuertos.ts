import { computed, ref, watch } from 'vue';
import { buscarAeropuertosVinculables, etiquetaAeropuerto, type AeropuertoVinculable } from '../services/aeropuertos';
import type { BackendRequest } from '../services/http';

const ESPERA_BUSQUEDA_MS = 200;

/**
 * Opciones de un selector de aeropuertos para vincular: sin término muestra el catálogo y
 * desde dos caracteres busca por código o nombre. Solo aplica la última búsqueda.
 */
export function useBuscadorAeropuertos(request: BackendRequest, alFallar: (mensaje: string) => void) {
  const termino = ref('');
  const aeropuertos = ref<AeropuertoVinculable[]>([]);
  const buscando = ref(false);
  let version = 0;

  watch(termino, (actual, _, onCleanup) => {
    const propia = ++version;
    const controller = new AbortController();
    buscando.value = true;
    const timer = setTimeout(async () => {
      try {
        const filas = await buscarAeropuertosVinculables(request, actual, controller.signal);
        if (propia === version) aeropuertos.value = filas;
      } catch {
        if (propia === version && !controller.signal.aborted) alFallar('No se pudieron buscar aeropuertos.');
      } finally {
        if (propia === version) buscando.value = false;
      }
    }, ESPERA_BUSQUEDA_MS);
    onCleanup(() => {
      clearTimeout(timer);
      controller.abort();
    });
  }, { immediate: true });

  const opciones = computed(() => aeropuertos.value.map(a => ({ label: etiquetaAeropuerto(a), value: a.id })));
  return { termino, opciones, buscando };
}
