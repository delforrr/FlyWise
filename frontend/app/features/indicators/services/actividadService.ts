import { consulta, LIMITE_PAGINA, type BackendRequest } from '~/shared/services/http';
import type { Pagina } from '~/shared/types/paginacion';
import type { Configuracion, Ejecucion, Identidad, Muestra, Resultado, Revision } from '../types/actividad';
import type { Periodo } from '~/shared/types/periodo';

const BASE = '/administracion/actividad-anac';

export interface FiltrosActividad {
  periodo: Periodo;
  aeropuerto: string;
  operador: string;
  clasificacion: string;
  calidad: string;
  movimiento: 'todos' | 'DESPEGUE' | 'ATERRIZAJE';
}

/** Movimientos ANAC publicados, su importación mensual y las correspondencias de aeropuertos. */
export function createActividadService(request: BackendRequest) {
  return {
    /** Movimientos del mes o, con `conectividad`, salidas agrupadas por ruta. */
    consultar(filtros: FiltrosActividad, conectividad: boolean, pagina: number, signal?: AbortSignal) {
      return request<Resultado>(`${BASE}${conectividad ? '/conectividad' : ''}`, {
        query: consulta({ ...filtros, pagina, limite: LIMITE_PAGINA }),
        signal,
      });
    },
    revisiones: (periodo: Periodo, signal?: AbortSignal) => request<Revision[]>(`${BASE}/revisiones`, { query: { periodo }, signal }),
    ejecuciones: (signal?: AbortSignal) => request<Ejecucion[]>(`${BASE}/ejecuciones`, { signal }),
    correspondencias: (periodo: Periodo, pagina: number, signal?: AbortSignal) =>
      request<Pagina<Identidad>>(`${BASE}/correspondencias`, { query: { periodo, pagina, limite: LIMITE_PAGINA }, signal }),
    vincular: (codigo: string, aeropuertoId: string | undefined) =>
      request<{ codigo: string; aeropuertoId: string }>(`${BASE}/correspondencias`, { method: 'PATCH', body: { codigo, aeropuertoId } }),
    configuracion: () => request<Configuracion>(`${BASE}/configuracion`),
    guardarConfiguracion: (configuracion: Configuracion) =>
      request<Configuracion>(`${BASE}/configuracion`, { method: 'PATCH', body: configuracion }),
    importar: (periodo: Periodo) => request<{ ejecucionId: string }>(`${BASE}/ejecutar`, { method: 'POST', body: { periodo } }),
    reintentar: (ejecucionId: string) => request<{ ejecucionId: string }>(`${BASE}/ejecuciones/${ejecucionId}/reintentar`, { method: 'POST' }),
    muestras: (ejecucionId: string, intento: number, signal?: AbortSignal) =>
      request<Muestra[]>(`${BASE}/ejecuciones/${ejecucionId}/muestras`, { query: { intento }, signal }),
  };
}
