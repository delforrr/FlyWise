import type { BackendRequest } from '~/shared/services/http';
import type { CiudadIndice, FichaDestino, ItinerarioDestino } from '../types/turismo';

/** Lecturas públicas del módulo turístico. */
export function createTurismoService(request: BackendRequest) {
  return {
    buscar: (texto: string, signal?: AbortSignal) =>
      request<CiudadIndice[]>('/destinos', { query: { q: texto }, signal }),
    destacados: (signal?: AbortSignal) => request<CiudadIndice[]>('/destinos/destacados', { signal }),
    ficha: (iata: string, origen: string | null, signal?: AbortSignal) =>
      request<FichaDestino>(`/destinos/${encodeURIComponent(iata)}`, {
        query: { origen: origen ?? undefined },
        signal,
      }),
    itinerario: (iata: string, dias: number, signal?: AbortSignal) =>
      request<ItinerarioDestino>(`/destinos/${encodeURIComponent(iata)}/itinerario`, { query: { dias }, signal }),
  };
}
