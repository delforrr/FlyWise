import type { BackendRequest } from '~/shared/services/http';
import type { Pagina } from '~/shared/types/paginacion';

export interface PaisAdministracion {
  id: string;
  nombre: string;
  codigoIso: string | null;
  cantidadAeropuertos: number;
  cantidadAerolineas: number;
}

/** Países del catálogo; solo lectura, llegan con la importación. */
export function createPaisesService(request: BackendRequest) {
  return {
    listar(filtros: { busqueda?: string; pagina: number; limite: number }, signal?: AbortSignal) {
      return request<Pagina<PaisAdministracion>>('/administracion/paises', { query: filtros, signal });
    },
  };
}
