import { shallowRef } from 'vue';
import { useBackendRequest } from '~/shared/composables/useBackendRequest';
import { useSolicitudVigente } from '~/shared/composables/useSolicitudVigente';
import { createDestinoService } from '../services/destinoService';
import type { InformacionDestino } from '../types/destino';

/**
 * Información del destino bajo demanda: se pide al abrir el panel, así las fuentes
 * externas solo se consultan cuando alguien la quiere ver.
 */
export function useDestino() {
  const servicio = createDestinoService(useBackendRequest({ notificarError: false }));
  const lectura = useSolicitudVigente();
  const informacion = shallowRef<InformacionDestino | null>(null);
  const estado = shallowRef<'idle' | 'pending' | 'success' | 'error'>('idle');
  let iataCargado: string | null = null;

  async function cargar(iata: string) {
    if (iataCargado === iata && estado.value !== 'error') return;
    lectura.cancelar();
    iataCargado = iata;
    informacion.value = null;
    estado.value = 'pending';
    const signal = lectura.iniciar();
    try {
      const respuesta = await servicio.destino(iata, signal);
      if (signal.aborted) return;
      informacion.value = respuesta;
      estado.value = 'success';
    } catch {
      if (!signal.aborted) estado.value = 'error';
    }
  }

  /** Al cambiar de destino se descarta lo cargado; se vuelve a pedir al abrir. */
  function reiniciar() {
    lectura.cancelar();
    iataCargado = null;
    informacion.value = null;
    estado.value = 'idle';
  }

  return { informacion, estado, cargar, reiniciar };
}
