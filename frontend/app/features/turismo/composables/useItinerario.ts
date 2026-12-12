import { toValue, type MaybeRefOrGetter } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { createTurismoService } from '../services/turismoService';
import type { EstadoBloque } from '../utils/presentacionTurismo';

export const DIAS_ITINERARIO = [1, 2, 3, 4, 5] as const;
const DIAS_POR_DEFECTO = 3;

/**
 * Itinerario sugerido de la ciudad, pedido en el cliente: no hace falta en el HTML y suma
 * consultas a Wikidata la primera vez. Al cambiar los días se conserva el anterior a la vista
 * (`actualizando`) hasta que llega el nuevo.
 */
export function useItinerario(iata: MaybeRefOrGetter<string>) {
  const servicio = createTurismoService(useBackendRequest({ notificarError: false }));
  const dias = ref<number>(DIAS_POR_DEFECTO);
  const { data, status, refresh } = useAsyncData(
    computed(() => `itinerario:${toValue(iata)}:${dias.value}`),
    (_nuxtApp, { signal }) => servicio.itinerario(toValue(iata), dias.value, signal),
    { lazy: true, server: false, default: () => null },
  );

  const estado = computed<EstadoBloque>(() => {
    if (status.value === 'error') return 'error';
    if (!data.value) return 'cargando';
    return data.value.itinerario.length ? 'listo' : 'vacio';
  });
  const actualizando = computed(() => status.value === 'pending' && Boolean(data.value));

  return { dias, itinerario: data, estado, actualizando, reintentar: refresh };
}
