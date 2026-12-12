import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { createResumenService } from '../services/resumenService';
import type { ResumenRed } from '../types/resumen';

/**
 * Resumen público de la red para la portada. Se resuelve con `useAsyncData`: el HTML del
 * servidor ya trae el promedio y la hidratación reutiliza el payload en lugar de repetir la
 * lectura.
 */
export function useResumenRed() {
  const servicio = createResumenService(useBackendRequest({ notificarError: false }));
  const { data: resumen, status } = useAsyncData<ResumenRed | null>(
    'resumen-red',
    (_nuxtApp, { signal }) => servicio.resumen(signal),
    {
      // El servidor espera la lectura para pintar el HTML; en el cliente, la navegación no
      // se bloquea y la portada muestra su estado de carga.
      lazy: true,
      default: () => null,
      // Volver a la portada dentro de la misma navegación reutiliza lo ya resuelto.
      getCachedData: (key, nuxtApp) =>
        (nuxtApp.payload.data[key] as ResumenRed | null | undefined) ?? undefined,
    },
  );
  const cargando = computed(() => status.value === 'pending');
  const error = computed(() => status.value === 'error');
  /** Hay resumen pero sin período publicado: la red todavía no tiene puntualidad. */
  const sinDatos = computed(() => resumen.value != null && resumen.value.otp15 === null);

  return { resumen, cargando, error, sinDatos };
}
