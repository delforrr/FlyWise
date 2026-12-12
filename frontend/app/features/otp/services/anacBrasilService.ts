import type { BackendRequest } from '~/shared/services/http';
import type { CargaFuente, EstadoFuente } from '~/shared/types/fuente';
import type { Periodo } from '~/shared/types/periodo';

const BASE = '/administracion/anac-brasil';

/** Panel de ANAC Brasil (VRA): estado, cargas, carga de un mes y reintento. */
export function createAnacBrasilService(request: BackendRequest) {
  return {
    estado: (signal?: AbortSignal) => request<EstadoFuente>(`${BASE}/estado`, { signal }),
    cargas: (signal?: AbortSignal) => request<CargaFuente[]>(`${BASE}/cargas`, { signal }),
    ejecutar: (periodo: Periodo) =>
      request<{ ejecucionId: string }>(`${BASE}/ejecutar`, { method: 'POST', body: { periodo } }),
    reintentar: (ejecucionId: string) =>
      request<{ ejecucionId: string }>(`${BASE}/ejecuciones/${ejecucionId}/reintentar`, { method: 'POST' }),
  };
}
