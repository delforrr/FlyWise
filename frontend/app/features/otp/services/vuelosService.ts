import type { EjecucionEtl, ProveedorOperaciones } from '~/shared/types/ejecucion';
import { consulta, LIMITE_PAGINA, type BackendRequest } from '~/shared/services/http';
import type { Pagina } from '~/shared/types/paginacion';
import type { DetalleOperacion, EstadoOperacion, Vuelo } from '../types/operaciones';
import type { Periodo } from '~/shared/types/periodo';

const API_CARGA_VUELOS = '/administracion/cargas-vuelos';

/** Filtros de la consulta de operaciones; `null` o "todos"/"todas" no filtran. */
export interface FiltrosOperaciones {
  periodo: Periodo;
  origenId: string | null;
  destinoId: string | null;
  aerolineaId: string | null;
  resultado: EstadoOperacion | 'todos';
  fuente: ProveedorOperaciones | 'todas';
}

export type SolicitudCargaVuelos = { periodo?: Periodo } & (
  | { alcance: 'mensual' }
  | { alcance: 'tramo'; origenId: string; destinoId: string }
);
export interface OpcionesCargaVuelos { ultimoMesCerrado: string; coberturaMensual: string }
export interface EjecucionCarga { ejecucionId: string; periodo: Periodo }
export type ResultadoEjecucion = Pick<EjecucionEtl, 'estado' | 'filasProcesadas' | 'mensajeError'>;

/** Consulta de operaciones finalizadas y carga de vuelos por ETL. */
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
    opcionesCarga(signal?: AbortSignal) {
      return request<OpcionesCargaVuelos>(API_CARGA_VUELOS, { signal });
    },
    iniciarCarga(solicitud: SolicitudCargaVuelos, signal?: AbortSignal) {
      return request<EjecucionCarga>(API_CARGA_VUELOS, { method: 'POST', body: solicitud, signal });
    },
    estadoEjecucion(ejecucionId: string, signal?: AbortSignal) {
      return request<ResultadoEjecucion>(`/etl/ejecuciones/${ejecucionId}`, { signal });
    },
  };
}
