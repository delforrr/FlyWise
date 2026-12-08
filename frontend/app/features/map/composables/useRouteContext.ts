import { onMounted, shallowRef, watch } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import type { FlightRoute } from '~/shared/types/route';
import { createMapaService } from '../services/mapaService';
import type { ContextoRuta } from '../types/map';

export function useRouteContext(route: () => FlightRoute) {
  const servicio = createMapaService(useBackendRequest({ notificarError: false }));
  const lectura = useSolicitudVigente();
  const context = shallowRef<ContextoRuta | null>(null);

  onMounted(() => {
    watch([
      () => route().origen.id,
      () => route().destino.id,
      // El mes es el que resolvió el backend para la puntualidad; sin él, cada fuente usa lo último.
      () => route().puntualidad.periodo,
    ], async ([origenId, destinoId, periodo]) => {
      lectura.cancelar();
      context.value = null;

      const signal = lectura.iniciar();
      try {
        const response = await servicio.contexto({ origenId, destinoId, periodo: periodo ?? undefined }, signal);
        if (!signal.aborted) context.value = response;
      } catch {
        // Las fuentes externas son opcionales para mostrar el tramo.
      }
    }, { immediate: true, flush: 'sync' });
  });
  return context;
}
