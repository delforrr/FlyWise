import type { IndicadoresAeropuerto } from '../types/indicadoresAeropuerto';
import type { BackendRequest } from './http';

export function createIndicadoresAeropuertoService(request: BackendRequest) {
  return {
    leer: (aeropuertoId: string, signal?: AbortSignal) =>
      request<IndicadoresAeropuerto>(`/metricas/aeropuertos/${aeropuertoId}/indicadores`, { signal }),
  };
}
