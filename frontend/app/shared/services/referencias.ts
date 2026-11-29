import { LIMITE_PAGINA, type BackendRequest } from './http';
import type { Pagina } from '../types/paginacion';
import type { RecursoReferencia, ReferenciaCatalogo } from '../types/referencia';

/** Opciones vigentes de aerolíneas o países para un selector; los países son pocos y llegan completos. */
export function createReferenciasService(request: BackendRequest) {
  return {
    async opciones(recurso: RecursoReferencia, busqueda: string, signal?: AbortSignal): Promise<ReferenciaCatalogo[]> {
      if (recurso === 'paises') return request<ReferenciaCatalogo[]>('/paises', { signal });
      const pagina = await request<Pagina<ReferenciaCatalogo>>(`/administracion/${recurso}`, {
        query: { busqueda, limite: LIMITE_PAGINA, estado: 'vigentes' },
        signal,
      });
      return pagina.datos;
    },
  };
}
