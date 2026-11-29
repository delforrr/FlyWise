import type { BackendRequest, Pagina } from '~/shared/services/http';

export type TipoCorrespondenciaBts = 'aeropuertos' | 'operadores';
export interface CorrespondenciaBts { identificador: string; codigo: string }

const API = '/administracion/bts/correspondencias';

/** Códigos de BTS (aeropuertos y operadores DOT) que todavía no tienen entidad en el catálogo. */
export function createBtsService(request: BackendRequest) {
  return {
    pendientes(tipo: TipoCorrespondenciaBts, pagina: number) {
      return request<Pagina<CorrespondenciaBts>>(API, { query: { tipo, pagina } });
    },
    vincular(tipo: TipoCorrespondenciaBts, identificador: string, entidadId: string) {
      return request<unknown>(API, { method: 'PATCH', body: { tipo, identificador, entidadId } });
    },
  };
}
