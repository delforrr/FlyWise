import { consulta, LIMITE_PAGINA, type BackendRequest } from '~/shared/services/http';
import type { CargaFuente, EstadoFuente } from '~/shared/types/fuente';
import type { Pagina } from '~/shared/types/paginacion';
import type { CodigoSinReconocer, FiltrosOag, PuntualidadTramo } from '../types/oag';

const BASE = '/administracion/oag';

/** Carga mensual OAG: estado, cargas, puntualidad por tramo y códigos sin reconocer. */
export function createOagService(request: BackendRequest) {
  return {
    estado: (signal?: AbortSignal) => request<EstadoFuente>(`${BASE}/estado`, { signal }),
    ejecuciones: (signal?: AbortSignal) => request<CargaFuente[]>(`${BASE}/ejecuciones`, { signal }),
    puntualidad: (filtros: FiltrosOag, pagina: number, signal?: AbortSignal) =>
      request<Pagina<PuntualidadTramo>>(`${BASE}/puntualidad`, {
        query: consulta({
          periodo: filtros.periodo,
          origenId: filtros.origenId ?? '',
          destinoId: filtros.destinoId ?? '',
          aerolineaId: filtros.aerolineaId ?? '',
          pagina,
          limite: LIMITE_PAGINA,
        }),
        signal,
      }),
    sinReconocer: () => request<CodigoSinReconocer[]>(`${BASE}/sin-reconocer`),
    ejecutar: () => request<{ ejecucionId: string }>(`${BASE}/ejecutar`, { method: 'POST', body: {} }),
    reintentar: (ejecucionId: string) =>
      request<{ ejecucionId: string }>(`${BASE}/ejecuciones/${ejecucionId}/reintentar`, { method: 'POST' }),
  };
}
