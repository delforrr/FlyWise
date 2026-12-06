import type { BackendRequest } from '~/shared/services/http';
import type { InformacionDestino } from '../types/destino';

/** Información turística y aviso de viaje de un destino (RF-04). */
export function createDestinoService(request: BackendRequest) {
  return {
    destino: (iata: string, signal?: AbortSignal) =>
      request<InformacionDestino>(`/destinos/${encodeURIComponent(iata)}`, { signal }),
  };
}
