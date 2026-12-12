import { toValue, type MaybeRefOrGetter } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { createTurismoService } from '../services/turismoService';
import type { EstadoBloque } from '../utils/presentacionTurismo';

/**
 * Precios orientativos desde un origen, pedidos en el cliente: consultan a un proveedor
 * externo y no hacen falta en el HTML. El origen arranca en el de la ficha (o el del backend
 * por defecto) y el usuario puede cambiarlo; el resultado anterior queda a la vista mientras
 * llega el nuevo.
 */
export function usePrecios(iata: MaybeRefOrGetter<string>, origenInicial: MaybeRefOrGetter<string | null>) {
  const servicio = createTurismoService(useBackendRequest({ notificarError: false }));
  const origen = ref<string | null>(toValue(origenInicial));
  watch(() => toValue(origenInicial), (valor) => { origen.value = valor; });
  const { data, status, refresh } = useAsyncData(
    computed(() => `precios:${toValue(iata)}:${origen.value ?? 'defecto'}`),
    (_nuxtApp, { signal }) => servicio.precios(toValue(iata), origen.value, signal),
    { lazy: true, server: false, default: () => null },
  );

  // Sin precios para un origen el bloque sigue «listo»: el componente lo dice y deja elegir
  // otro. Solo queda vacío si el servidor no tiene token del proveedor.
  const estado = computed<EstadoBloque>(() => {
    if (status.value === 'error') return 'error';
    if (!data.value) return 'cargando';
    return data.value.configurado ? 'listo' : 'vacio';
  });
  const actualizando = computed(() => status.value === 'pending' && Boolean(data.value));

  return { origen, precios: data, estado, actualizando, reintentar: refresh };
}
