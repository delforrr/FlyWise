import { onMounted, shallowRef, watch } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import type { FlightRoute } from '~/types/route';
import type { Periodo } from '~/types/periodo';

interface RouteContext {
  actividad: { despegues: number } | null;
  indicadores: { aeropuerto: string; desde: string; hasta: string; puntualidadLlegada: number }[];
}

export function useRouteContext(route: () => FlightRoute) {
  const request = useBackendRequest({ notificarError: false });
  const context = shallowRef<(RouteContext & { periodo: Periodo }) | null>(null);

  onMounted(() => {
    watch([
      () => route().origen.id,
      () => route().destino.id,
      // El mes es el que resolvió el backend para la puntualidad de la ruta.
      () => route().puntualidad.periodo,
    ], async ([origenId, destinoId, periodo], _, onCleanup) => {
      context.value = null;
      if (!periodo) return;

      const controller = new AbortController();
      onCleanup(() => controller.abort());
      try {
        const response = await request<RouteContext>('/metricas/mapa/contexto', {
          query: { origenId, destinoId, periodo },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) context.value = { ...response, periodo };
      } catch {
        // Las fuentes externas son opcionales para mostrar el tramo.
      }
    }, { immediate: true, flush: 'sync' });
  });
  return context;
}
