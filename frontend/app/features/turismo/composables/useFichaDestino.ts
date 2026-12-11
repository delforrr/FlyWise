import { toValue, type MaybeRefOrGetter } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { estadoHttp } from '~/shared/services/http';
import { createTurismoService } from '../services/turismoService';
import { mensajeErrorFicha } from '../utils/presentacionTurismo';

/**
 * Ficha de una ciudad, resuelta con `useAsyncData`: el servidor entrega la guía en el HTML
 * y la hidratación reutiliza el payload. La clave incluye IATA y origen, así una navegación
 * a otra ciudad cancela y reemplaza la lectura anterior.
 */
export function useFichaDestino(iata: MaybeRefOrGetter<string>, origen: MaybeRefOrGetter<string | null>) {
  const servicio = createTurismoService(useBackendRequest({ notificarError: false }));
  const clave = computed(() => `destino:${toValue(iata)}:${toValue(origen) ?? 'directo'}`);
  const {
    data,
    status,
    error: causa,
    refresh,
  } = useAsyncData(
    clave,
    (_nuxtApp, { signal }) => servicio.ficha(toValue(iata), toValue(origen), signal),
    {
      // El servidor resuelve la ficha para el HTML; al navegar entre ciudades en el cliente
      // la página sigue visible y muestra el esqueleto en lugar de esperar.
      lazy: true,
      default: () => null,
    },
  );

  const estado = computed<'pending' | 'success' | 'error'>(() => {
    if (status.value === 'success') return 'success';
    if (status.value === 'error') return 'error';
    return 'pending';
  });
  // Al cambiar de ciudad, useAsyncData conserva la anterior mientras carga; se oculta para
  // mostrar el esqueleto (y la previa del destino nuevo) en lugar de mezclar ciudades.
  const ficha = computed(() => (estado.value === 'pending' ? null : data.value));
  const mensajeError = computed(() => (estado.value === 'error' ? mensajeErrorFicha(causa.value) : null));
  const codigoError = computed(() => estadoHttp(causa.value));
  /** 400, 404 y 409 son definitivos para ese código; el resto (caída, 5xx) se puede reintentar. */
  const puedeReintentar = computed(() => estado.value === 'error' && ![400, 404, 409].includes(codigoError.value ?? 0));

  return { ficha, estado, mensajeError, puedeReintentar, cargar: refresh };
}
