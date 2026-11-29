import { LIMITE_PAGINA, type BackendRequest } from '~/shared/services/http';
import type { Pagina } from '~/shared/types/paginacion';

export type TipoCorrespondenciaBts = 'aeropuertos' | 'operadores';
export interface CorrespondenciaBts { identificador: string; codigo: string }

const API = '/administracion/bts/correspondencias';

/** Códigos de BTS (aeropuertos y operadores DOT) que todavía no tienen entidad en el catálogo. */
export function createBtsService(request: BackendRequest) {
  return {
    pendientes(tipo: TipoCorrespondenciaBts, pagina: number, signal?: AbortSignal) {
      return request<Pagina<CorrespondenciaBts>>(API, { query: { tipo, pagina, limite: LIMITE_PAGINA }, signal });
    },
    vincular(tipo: TipoCorrespondenciaBts, identificador: string, entidadId: string) {
      return request<{ resuelto: true }>(API, { method: 'PATCH', body: { tipo, identificador, entidadId } });
    },
  };
}
