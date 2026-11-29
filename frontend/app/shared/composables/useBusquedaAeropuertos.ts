import { ref, watch } from 'vue';
import { createAeropuertosService, MINIMO_BUSQUEDA } from '../services/aeropuertos';
import type { Aeropuerto } from '../types/airport';
import { mapAeropuerto } from '../utils/aeropuerto';
import { useBackendRequest } from './useBackendRequest';
import { useSolicitudVigente } from './useSolicitudVigente';

const ESPERA_BUSQUEDA_MS = 250;

/**
 * Aeropuertos vigentes que coinciden con lo que se escribe, desde `MINIMO_BUSQUEDA` caracteres
 * y tras una espera. Solo aplica la última búsqueda; un término corto vacía los resultados.
 */
export function useBusquedaAeropuertos(termino: () => string) {
  const servicio = createAeropuertosService(useBackendRequest());
  const resultados = ref<Aeropuerto[]>([]);
  const buscando = ref(false);
  const fallo = ref(false);
  const lectura = useSolicitudVigente();

  watch(() => termino().trim(), (texto, _, onCleanup) => {
    lectura.cancelar();
    resultados.value = [];
    buscando.value = false;
    fallo.value = false;
    if (texto.length < MINIMO_BUSQUEDA) return;

    const signal = lectura.iniciar();
    buscando.value = true;
    const timer = setTimeout(async () => {
      try {
        const filas = await servicio.buscar(texto, signal);
        if (!signal.aborted) resultados.value = filas.map(mapAeropuerto);
      } catch {
        if (!signal.aborted) fallo.value = true;
      } finally {
        if (!signal.aborted) buscando.value = false;
      }
    }, ESPERA_BUSQUEDA_MS);
    onCleanup(() => clearTimeout(timer));
  });

  return { resultados, buscando, fallo };
}
