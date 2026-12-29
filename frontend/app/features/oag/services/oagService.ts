import type { BackendRequest } from '~/shared/services/http';
import type { CargaFuente, EstadoFuente } from '~/shared/types/fuente';
import type { CampaniaOag, CodigoSinReconocer, ConsumoOag, ProgresoOag } from '../types/oag';

const BASE = '/administracion/oag';

/** Carga mensual OAG: estado, cargas, progreso y códigos sin reconocer. */
export function createOagService(request: BackendRequest) {
  return {
    estado: (signal?: AbortSignal) => request<EstadoFuente>(`${BASE}/estado`, { signal }),
    ejecuciones: (signal?: AbortSignal) => request<CargaFuente[]>(`${BASE}/ejecuciones`, { signal }),
    sinReconocer: () => request<CodigoSinReconocer[]>(`${BASE}/sin-reconocer`),
    progreso: (signal?: AbortSignal) => request<ProgresoOag>(`${BASE}/progreso`, { signal }),
    campania: () => request<CampaniaOag>(`${BASE}/campania`),
    fijarConsumo: (usadas: number) => request<ConsumoOag>(`${BASE}/consumo`, { method: 'PATCH', body: { usadas } }),
    /** Abre una tanda de la carga mensual con las rutas que faltan. */
    importar: () => request<{ ejecucionId: string }>(`${BASE}/campania`, { method: 'POST' }),
    /** Deja de llamar a OAG y publica lo leído. */
    detener: (ejecucionId: string) =>
      request<{ ejecucionId: string }>(`${BASE}/ejecuciones/${ejecucionId}/detener`, { method: 'POST' }),
    reintentar: (ejecucionId: string) =>
      request<{ ejecucionId: string }>(`${BASE}/ejecuciones/${ejecucionId}/reintentar`, { method: 'POST' }),
  };
}
