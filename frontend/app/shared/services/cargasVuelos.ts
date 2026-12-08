import type { BackendRequest } from './http';
import type { Periodo } from '../types/periodo';

const API = '/administracion/cargas-vuelos';

export type SolicitudCargaVuelos = { periodo?: Periodo } & (
  | { alcance: 'mensual' }
  | { alcance: 'tramo'; origenId: string; destinoId: string }
);
/** `ultimoMesMensual`: último mes que publicó la fuente mensual (BTS); null si no se pudo consultar. */
export interface OpcionesCargaVuelos { ultimoMesCerrado: string; coberturaMensual: string; ultimoMesMensual: string | null }

/** Carga manual de vuelos: un mes completo (BTS) o un tramo (OAG). */
export function createCargasVuelosService(request: BackendRequest) {
  return {
    opciones: (signal?: AbortSignal) => request<OpcionesCargaVuelos>(API, { signal }),
    iniciar: (solicitud: SolicitudCargaVuelos) =>
      request<{ ejecucionId: string; periodo: Periodo }>(API, { method: 'POST', body: solicitud }),
  };
}
