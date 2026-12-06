import type { BackendRequest } from '~/shared/services/http';
import type { EjecucionOag, EstadoOag } from '../types/oag';

const BASE = '/administracion/oag';

/** Carga mensual OAG: estado, ejecuciones, ejecución manual y reintento. */
export function createOagService(request: BackendRequest) {
  return {
    estado: (signal?: AbortSignal) => request<EstadoOag>(`${BASE}/estado`, { signal }),
    ejecuciones: (signal?: AbortSignal) => request<EjecucionOag[]>(`${BASE}/ejecuciones`, { signal }),
    ejecutar: () => request<{ ejecucionId: string }>(`${BASE}/ejecutar`, { method: 'POST', body: {} }),
    reintentar: (ejecucionId: string) =>
      request<{ ejecucionId: string }>(`${BASE}/ejecuciones/${ejecucionId}/reintentar`, { method: 'POST' }),
  };
}
