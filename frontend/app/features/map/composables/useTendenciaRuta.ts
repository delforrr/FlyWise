import { computed, onMounted, shallowRef, watch } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import type { FlightRoute } from '~/shared/types/route';
import { createMapaService } from '../services/mapaService';
import type { PuntoTendencia, TendenciaRuta } from '../types/map';

/** Tendencia mensual del par seleccionado; se vuelve a pedir al cambiar origen o destino. */
export function useTendenciaRuta(route: () => FlightRoute) {
  const servicio = createMapaService(useBackendRequest({ notificarError: false }));
  const lectura = useSolicitudVigente();
  const tendencia = shallowRef<TendenciaRuta | null>(null);

  onMounted(() => {
    watch([() => route().origen.id, () => route().destino.id], async ([origenId, destinoId]) => {
      lectura.cancelar();
      tendencia.value = null;
      const signal = lectura.iniciar();
      try {
        const respuesta = await servicio.tendencia({ origenId, destinoId }, signal);
        if (!signal.aborted) tendencia.value = respuesta;
      } catch {
        // La tendencia complementa el tramo: si falla, la tarjeta sigue sin ella.
      }
    }, { immediate: true, flush: 'sync' });
  });

  /** Puntos de la serie del par (aerolinea = null) o de una aerolínea por IATA. */
  const serie = (aerolinea: string | null): PuntoTendencia[] =>
    tendencia.value?.series.find((s) => s.aerolinea === aerolinea)?.puntos ?? [];
  const delPar = computed(() => serie(null));

  return { tendencia, delPar, serie };
}
