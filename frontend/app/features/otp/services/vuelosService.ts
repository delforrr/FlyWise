import type { ProveedorOperaciones } from '~/shared/types/ejecucion';
import { consulta, LIMITE_PAGINA, type BackendRequest } from '~/shared/services/http';
import type { Pagina } from '~/shared/types/paginacion';
import type { DetalleOperacion, EstadoOperacion, Vuelo } from '../types/operaciones';
import type { Periodo } from '~/shared/types/periodo';

/** Filtros de la consulta de operaciones; `null` o "todos"/"todas" no filtran. */
export interface FiltrosOperaciones {
  periodo: Periodo;
  origenId: string | null;
  destinoId: string | null;
  aerolineaId: string | null;
  resultado: EstadoOperacion | 'todos';
  fuente: ProveedorOperaciones | 'todas';
}

/** Consulta de operaciones finalizadas. */
export function createVuelosService(request: BackendRequest) {
  return {
    listar(filtros: FiltrosOperaciones, pagina: number, signal?: AbortSignal) {
      return request<Pagina<Vuelo>>('/administracion/vuelos', {
        query: consulta({ ...filtros, pagina, limite: LIMITE_PAGINA }),
        signal,
      });
    },
    detalle(id: string, signal?: AbortSignal) {
      return request<DetalleOperacion>(`/administracion/vuelos/${id}`, { signal });
    },
  };
}
