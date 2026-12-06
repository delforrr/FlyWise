import { computed, shallowRef } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { estadoHttp } from '~/shared/services/http';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { createTurismoService } from '../services/turismoService';
import type { FichaDestino } from '../types/turismo';
import { mensajeErrorFicha } from '../utils/presentacionTurismo';

/**
 * Ficha de una ciudad. Sin caché en el cliente (el módulo no funciona sin conexión): cada
 * visita la pide y una navegación nueva cancela la anterior.
 */
export function useFichaDestino() {
  const servicio = createTurismoService(useBackendRequest({ notificarError: false }));
  const lectura = useSolicitudVigente();
  const ficha = shallowRef<FichaDestino | null>(null);
  const estado = shallowRef<'pending' | 'success' | 'error'>('pending');
  const mensajeError = shallowRef<string | null>(null);
  const codigoError = shallowRef<number | undefined>();
  /** 400, 404 y 409 son definitivos para ese código; el resto (caída, 5xx) se puede reintentar. */
  const puedeReintentar = computed(() => estado.value === 'error' && ![400, 404, 409].includes(codigoError.value ?? 0));

  async function cargar(iata: string, origen: string | null) {
    const signal = lectura.iniciar();
    ficha.value = null;
    estado.value = 'pending';
    mensajeError.value = null;
    codigoError.value = undefined;
    try {
      const respuesta = await servicio.ficha(iata, origen, signal);
      if (signal.aborted) return;
      ficha.value = respuesta;
      estado.value = 'success';
    } catch (error) {
      if (signal.aborted) return;
      mensajeError.value = mensajeErrorFicha(error);
      codigoError.value = estadoHttp(error);
      estado.value = 'error';
    }
  }

  return { ficha, estado, mensajeError, puedeReintentar, cargar };
}
