import type { BackendRequest } from '~/shared/services/http';
import type { ResumenRed } from '../types/resumen';

/** Lecturas públicas del resumen de métricas de la red. */
export function createResumenService(request: BackendRequest) {
  return {
    resumen: (signal?: AbortSignal) => request<ResumenRed>('/metricas/resumen', { signal }),
  };
}
