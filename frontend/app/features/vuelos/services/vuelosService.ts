import type { EtlJobRecord } from '~/features/etl/types/etl';
import type { BackendRequest, Pagina } from '~/shared/services/http';
import type { DetalleOperacion, EstadoOperacion, Vuelo } from '../types/operaciones';
import type { Periodo } from '~/types/periodo';

export const LIMITE_OPERACIONES = 20;
const API_CARGA_VUELOS = '/administracion/cargas-vuelos';

/** Filtros de la consulta de operaciones; `null` o "todos"/"todas" no filtran. */
export interface FiltrosOperaciones {
  periodo: Periodo;
  origenId: string | null;
  destinoId: string | null;
  aerolineaId: string | null;
  resultado: EstadoOperacion | 'todos';
  fuente: 'OAG' | 'BTS' | 'todas';
}

export type SolicitudCargaVuelos = { periodo?: Periodo } & (
  | { alcance: 'mensual' }
  | { alcance: 'tramo'; origenId: string; destinoId: string }
);
export interface OpcionesCargaVuelos { ultimoMesCerrado: string; coberturaMensual: string }
export interface EjecucionCarga { ejecucionId: string; periodo: Periodo }
export type ResultadoEjecucion = Pick<EtlJobRecord, 'estado' | 'filasProcesadas' | 'mensajeError'>;

/** Consulta de operaciones finalizadas y carga de vuelos por ETL. */
export function createVuelosService(request: BackendRequest) {
  return {
    listar(filtros: FiltrosOperaciones, pagina: number) {
      return request<Pagina<Vuelo>>('/administracion/vuelos', {
        query: {
          periodo: filtros.periodo || undefined,
          origenId: filtros.origenId ?? undefined,
          destinoId: filtros.destinoId ?? undefined,
          aerolineaId: filtros.aerolineaId ?? undefined,
          resultado: filtros.resultado === 'todos' ? undefined : filtros.resultado,
          fuente: filtros.fuente === 'todas' ? undefined : filtros.fuente,
          pagina,
          limite: LIMITE_OPERACIONES,
        },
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
