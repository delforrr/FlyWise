import { LIMITE_PAGINA, type BackendRequest } from '~/shared/services/http';
import type { CargaFuente, EstadoFuente } from '~/shared/types/fuente';
import type { Pagina } from '~/shared/types/paginacion';
import type { Periodo } from '~/shared/types/periodo';

export type TipoCorrespondenciaBts = 'aeropuertos' | 'operadores';
export interface CorrespondenciaBts { identificador: string; codigo: string }

/** Mes BTS publicado (`GET /administracion/bts/cobertura`). */
export interface MesPublicadoBts { periodo: Periodo; ejecucionId: string; filas: number; descartadas: number; publicadoEn: string }

const BASE = '/administracion/bts';
const API = `${BASE}/correspondencias`;

/** Panel BTS: estado, cargas, meses publicados y códigos sin entidad en el catálogo. */
export function createBtsService(request: BackendRequest) {
  return {
    estado: (signal?: AbortSignal) => request<EstadoFuente>(`${BASE}/estado`, { signal }),
    cargas: (signal?: AbortSignal) => request<CargaFuente[]>(`${BASE}/cargas`, { signal }),
    cobertura: () => request<MesPublicadoBts[]>(`${BASE}/cobertura`),
    reintentar: (ejecucionId: string) =>
      request<{ ejecucionId: string }>(`${BASE}/ejecuciones/${ejecucionId}/reintentar`, { method: 'POST' }),
    pendientes(tipo: TipoCorrespondenciaBts, pagina: number, signal?: AbortSignal) {
      return request<Pagina<CorrespondenciaBts>>(API, { query: { tipo, pagina, limite: LIMITE_PAGINA }, signal });
    },
    vincular(tipo: TipoCorrespondenciaBts, identificador: string, entidadId: string) {
      return request<{ resuelto: true }>(API, { method: 'PATCH', body: { tipo, identificador, entidadId } });
    },
  };
}
