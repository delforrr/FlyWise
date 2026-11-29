import { onMounted, shallowRef, watch } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import type { FlightRoute } from '~/shared/types/route';
import type { Periodo } from '~/shared/types/periodo';
import { createMapaService } from '../services/mapaService';
import type { ContextoRuta } from '../types/map';

export function useRouteContext(route: () => FlightRoute) {
  const servicio = createMapaService(useBackendRequest({ notificarError: false }));
  const lectura = useSolicitudVigente();
  const context = shallowRef<(ContextoRuta & { periodo: Periodo }) | null>(null);

  onMounted(() => {
    watch([
      () => route().origen.id,
      () => route().destino.id,
      // El mes es el que resolvió el backend para la puntualidad de la ruta.
      () => route().puntualidad.periodo,
    ], async ([origenId, destinoId, periodo]) => {
      lectura.cancelar();
      context.value = null;
      if (!periodo) return;

      const signal = lectura.iniciar();
      try {
        const response = await servicio.contexto({ origenId, destinoId, periodo }, signal);
        if (!signal.aborted) context.value = { ...response, periodo };
      } catch {
        // Las fuentes externas son opcionales para mostrar el tramo.
      }
    }, { immediate: true, flush: 'sync' });
  });
  return context;
}
